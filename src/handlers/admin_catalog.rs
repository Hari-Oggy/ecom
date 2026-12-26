use axum::{
    extract::{FromRequest, Multipart, Path, Query, Request, State},
    http::{header, StatusCode},
    Json,
};
use chrono::Utc;
use sea_orm::{
    prelude::Decimal, ActiveModelTrait, ColumnTrait, EntityTrait, PaginatorTrait, QueryFilter,
    QueryOrder, Set, TransactionTrait,
};
use std::collections::HashMap;
use std::str::FromStr;
use uuid::Uuid;

use crate::{
    dtos::admin_catalog::{
        ArchiveToggleDto, BlockedDeleteItemDto, BulkDeleteDto, BulkDeleteResponseDto,
        BulkStockUpdateDto, CatalogKpiCardDto, CategoriesListResponseDto, CategoryDto,
        CategoryMutationResponseDto, FabricTypeDto, FabricTypeMutationResponseDto,
        FabricTypesListResponseDto, PaginationDto, ProductListItemDto, ProductListQuery,
        ProductMediaDto, ProductMutationResponseDto, ProductVariantDto, ProductsListResponseDto,
        SimpleListQuery, UpsertFabricTypeDto, UpsertVariantDto, VariantMutationResponseDto,
    },
    entities::{
        fabric_types, order_items,
        prelude::{FabricTypes, OrderItems, ProductCategories, ProductMedia, ProductVariants, Products},
        product_categories, product_media, product_variants, products,
    },
    handlers::users::AppState,
    utils::{
        db_errors::{bad_request, conflict, map_db_error, not_found, ApiErrorResponse},
        upload_utils::save_catalog_media,
    },
};

const LOW_STOCK_THRESHOLD: i32 = 5;

fn decimal_to_f64(value: Decimal) -> f64 {
    value.to_string().parse::<f64>().unwrap_or(0.0)
}

fn parse_decimal(value: f64, field: &str) -> Result<Decimal, (StatusCode, Json<ApiErrorResponse>)> {
    if !value.is_finite() {
        return Err(bad_request(format!("{field} must be a valid finite number."), Some(field)));
    }
    Decimal::from_str(&format!("{value:.2}"))
        .map_err(|_| bad_request(format!("Invalid decimal value for {field}."), Some(field)))
}

fn format_inr(amount: f64, with_decimals: bool) -> String {
    let is_negative = amount < 0.0;
    let abs_val = amount.abs();
    let formatted = if with_decimals {
        format!("{abs_val:.2}")
    } else {
        format!("{:.0}", abs_val.round())
    };
    let (int_part, frac_part) = match formatted.split_once('.') {
        Some((i, f)) => (i, Some(f)),
        None => (formatted.as_str(), None),
    };
    let grouped = if int_part.len() <= 3 {
        int_part.to_string()
    } else {
        let (rest, last_three) = int_part.split_at(int_part.len() - 3);
        let mut chunks = Vec::new();
        let mut end = rest.len();
        while end > 0 {
            let start = end.saturating_sub(2);
            chunks.push(&rest[start..end]);
            end = start;
        }
        chunks.reverse();
        format!("{},{last_three}", chunks.join(","))
    };
    let sign = if is_negative { "-" } else { "" };
    match frac_part {
        Some(f) => format!("{sign}₹{grouped}.{f}"),
        None => format!("{sign}₹{grouped}"),
    }
}

fn normalize_slug(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut prev_dash = true;
    for ch in raw.trim().to_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch);
            prev_dash = false;
        } else if !prev_dash && (ch == '-' || ch == '_' || ch.is_whitespace() || ch == '/') {
            out.push('-');
            prev_dash = true;
        }
    }
    out.trim_matches('-').to_string()
}

fn format_num_compact(val: f64) -> String {
    if (val - val.round()).abs() < 1e-6 {
        format!("{}", val.round() as i64)
    } else {
        let s = format!("{val:.2}");
        s.trim_end_matches('0').trim_end_matches('.').to_string()
    }
}

fn format_dimension_label(
    len_val: Option<f64>,
    len_unit: Option<&str>,
    wid_val: Option<f64>,
    wid_unit: Option<&str>,
) -> Option<String> {
    let l = len_val.map(|v| format!("{}{}", format_num_compact(v), len_unit.unwrap_or("m")));
    let w = wid_val.map(|v| format!("{}{}", format_num_compact(v), wid_unit.unwrap_or("in")));
    match (l, w) {
        (Some(lv), Some(wv)) => Some(format!("{lv} × {wv}")),
        (Some(lv), None) => Some(lv),
        (None, Some(wv)) => Some(format!("{wv} width")),
        (None, None) => None,
    }
}

fn variant_to_dto(v: product_variants::Model, base_sale_price: f64) -> ProductVariantDto {
    let override_price = v.price_override.map(decimal_to_f64);
    let effective = override_price.unwrap_or(base_sale_price);
    let len_v = v.length_value.map(decimal_to_f64);
    let wid_v = v.width_value.map(decimal_to_f64);
    let stock_status = if v.stock_quantity <= 0 {
        "OUT"
    } else if v.stock_quantity <= LOW_STOCK_THRESHOLD {
        "LOW"
    } else {
        "IN_STOCK"
    };
    let computed_label = v.cut_length_label.clone().or_else(|| {
        format_dimension_label(len_v, v.length_unit.as_deref(), wid_v, v.width_unit.as_deref())
    });

    ProductVariantDto {
        id: v.id,
        product_id: v.product_id,
        color_name: v.color_name,
        color_hex: v.color_hex,
        length_value: len_v,
        length_unit: v.length_unit,
        width_value: wid_v,
        width_unit: v.width_unit,
        cut_length_label: computed_label,
        sku: v.sku,
        price_override: override_price,
        effective_price: effective,
        effective_price_display: format_inr(effective, true),
        stock_quantity: v.stock_quantity,
        stock_status,
        updated_at: v.updated_at.to_utc(),
    }
}

fn build_product_dto(
    p: products::Model,
    cat_map: &HashMap<Uuid, String>,
    media_rows: Vec<product_media::Model>,
    variant_rows: Vec<product_variants::Model>,
) -> ProductListItemDto {
    let mrp = decimal_to_f64(p.mrp);
    let sale = decimal_to_f64(p.sale_price);
    let discount_pct = if mrp > 0.0 && sale < mrp {
        (((mrp - sale) / mrp) * 100.0).round() as i32
    } else {
        0
    };
    let def_lv = p.default_length_value.map(decimal_to_f64);
    let def_wv = p.default_width_value.map(decimal_to_f64);
    let def_dim_label = format_dimension_label(
        def_lv,
        p.default_length_unit.as_deref(),
        def_wv,
        p.default_width_unit.as_deref(),
    );

    let variants: Vec<ProductVariantDto> = variant_rows
        .into_iter()
        .map(|v| variant_to_dto(v, sale))
        .collect();
    let variant_count = variants.len() as i64;
    let total_stock: i64 = variants.iter().map(|v| i64::from(v.stock_quantity.max(0))).sum();
    let low_stock_variant_count = variants
        .iter()
        .filter(|v| v.stock_quantity <= LOW_STOCK_THRESHOLD)
        .count() as i64;

    let stock_status = if !p.is_active {
        "ARCHIVED"
    } else if variant_count == 0 {
        "NO_VARIANTS"
    } else if total_stock <= 0 {
        "OUT"
    } else if low_stock_variant_count > 0 || total_stock <= i64::from(LOW_STOCK_THRESHOLD) {
        "LOW"
    } else {
        "IN_STOCK"
    };

    let media: Vec<ProductMediaDto> = media_rows
        .into_iter()
        .map(|m| ProductMediaDto {
            id: m.id,
            product_id: m.product_id,
            media_type: m.media_type,
            url: m.url,
            thumbnail_url: m.thumbnail_url,
            display_order: m.display_order,
        })
        .collect();
    let media_count = media.len() as i64;
    let category_title = p.category_id.and_then(|cid| cat_map.get(&cid).cloned());

    ProductListItemDto {
        id: p.id,
        category_id: p.category_id,
        category_title,
        pd_name: p.pd_name,
        slug: p.slug,
        pd_image: p.pd_image,
        fabric_type: p.fabric_type,
        product_detail: p.product_detail,
        mrp,
        mrp_display: format_inr(mrp, true),
        sale_price: sale,
        sale_price_display: format_inr(sale, true),
        discount_percentage: discount_pct,
        default_length_value: def_lv,
        default_length_unit: p.default_length_unit,
        default_width_value: def_wv,
        default_width_unit: p.default_width_unit,
        default_dimension_label: def_dim_label,
        is_active: p.is_active,
        archived_at: p.archived_at.map(|d| d.to_utc()),
        variant_count,
        total_stock,
        low_stock_variant_count,
        media_count,
        stock_status,
        media,
        variants,
        created_at: p.created_at.to_utc(),
        updated_at: p.updated_at.to_utc(),
    }
}

fn build_pagination(total: u64, page: u64, limit: u64) -> PaginationDto {
    let total_pages = if total == 0 {
        1
    } else {
        total.div_ceil(limit)
    };
    let clamped_page = page.clamp(1, total_pages);
    PaginationDto {
        page: clamped_page,
        limit,
        total_items: total,
        total_pages,
    }
}

fn build_catalog_kpi_cards(
    all_products: &[products::Model],
    all_variants: &[product_variants::Model],
    total_categories: u64,
    total_fabrics: u64,
) -> Vec<CatalogKpiCardDto> {
    let active_products = all_products.iter().filter(|p| p.is_active).count();
    let archived_products = all_products.len().saturating_sub(active_products);
    let low_or_out = all_variants
        .iter()
        .filter(|v| v.stock_quantity <= LOW_STOCK_THRESHOLD)
        .count();
    let out_of_stock = all_variants.iter().filter(|v| v.stock_quantity <= 0).count();

    vec![
        CatalogKpiCardDto {
            key: "products",
            title: "Products",
            value: all_products.len().to_string(),
            subtitle: if archived_products > 0 {
                format!("{active_products} active • {archived_products} archived")
            } else {
                format!("{active_products} active catalog items")
            },
            tone: "neutral",
        },
        CatalogKpiCardDto {
            key: "variants",
            title: "Variants (SKUs)",
            value: all_variants.len().to_string(),
            subtitle: "Color × L × W SKUs".to_string(),
            tone: "neutral",
        },
        CatalogKpiCardDto {
            key: "low_stock",
            title: "Low / Out of Stock",
            value: low_or_out.to_string(),
            subtitle: if out_of_stock > 0 {
                format!("{out_of_stock} out of stock • click to filter")
            } else {
                format!("Threshold ≤ {LOW_STOCK_THRESHOLD} units • click to filter")
            },
            tone: if out_of_stock > 0 {
                "error"
            } else if low_or_out > 0 {
                "warning"
            } else {
                "positive"
            },
        },
        CatalogKpiCardDto {
            key: "taxonomy",
            title: "Categories / Fabric Types",
            value: format!("{total_categories} / {total_fabrics}"),
            subtitle: "Dynamic cloth registry".to_string(),
            tone: "neutral",
        },
    ]
}

async fn load_single_product_dto(
    db: &sea_orm::DatabaseConnection,
    product: products::Model,
) -> Result<ProductListItemDto, (StatusCode, Json<ApiErrorResponse>)> {
    let cats = ProductCategories::find()
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "categories lookup", false))?;
    let cat_map: HashMap<Uuid, String> = cats
        .into_iter()
        .map(|c| (c.id, c.title.unwrap_or(c.slug)))
        .collect();

    let media = ProductMedia::find()
        .filter(product_media::Column::ProductId.eq(product.id))
        .order_by_asc(product_media::Column::DisplayOrder)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "product media lookup", false))?;

    let variants = ProductVariants::find()
        .filter(product_variants::Column::ProductId.eq(product.id))
        .order_by_asc(product_variants::Column::Sku)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "product variants lookup", false))?;

    Ok(build_product_dto(product, &cat_map, media, variants))
}

// =============================================================================
// PRODUCTS
// =============================================================================

/// GET /api/admin/products
pub async fn list_products(
    Query(query): Query<ProductListQuery>,
    State(state): State<AppState>,
) -> Result<Json<ProductsListResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let limit = query.limit.unwrap_or(10).clamp(1, 100);
    let requested_page = query.page.unwrap_or(1).max(1);

    let all_products = Products::find()
        .order_by_desc(products::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "products list", false))?;

    let all_variants = ProductVariants::find()
        .order_by_asc(product_variants::Column::Sku)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "variants list", false))?;

    let all_media = ProductMedia::find()
        .order_by_asc(product_media::Column::DisplayOrder)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "product media list", false))?;

    let all_categories = ProductCategories::find()
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "categories list", false))?;

    let total_fabrics = FabricTypes::find()
        .count(&state.db)
        .await
        .map_err(|e| map_db_error(e, "fabric types count", false))?;

    let kpi_cards = build_catalog_kpi_cards(
        &all_products,
        &all_variants,
        all_categories.len() as u64,
        total_fabrics,
    );

    let cat_map: HashMap<Uuid, String> = all_categories
        .into_iter()
        .map(|c| (c.id, c.title.unwrap_or(c.slug)))
        .collect();

    let mut media_map: HashMap<Uuid, Vec<product_media::Model>> = HashMap::new();
    for m in all_media {
        media_map.entry(m.product_id).or_default().push(m);
    }

    let mut variant_map: HashMap<Uuid, Vec<product_variants::Model>> = HashMap::new();
    for v in all_variants {
        variant_map.entry(v.product_id).or_default().push(v);
    }

    let mut dtos: Vec<ProductListItemDto> = all_products
        .into_iter()
        .map(|p| {
            let pid = p.id;
            build_product_dto(
                p,
                &cat_map,
                media_map.remove(&pid).unwrap_or_default(),
                variant_map.remove(&pid).unwrap_or_default(),
            )
        })
        .collect();

    // Filtering
    let search_q = query
        .search
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty());
    let category_filter = query
        .category_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("ALL"))
        .and_then(|s| Uuid::parse_str(s).ok());
    let fabric_filter = query
        .fabric_type
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("ALL"))
        .map(|s| s.to_ascii_uppercase());
    let stock_filter = query
        .stock
        .as_deref()
        .map(|s| s.trim().to_ascii_uppercase())
        .unwrap_or_else(|| "ALL".to_string());

    dtos.retain(|p| {
        if let Some(ref q) = search_q {
            let matches_product = p.pd_name.to_ascii_lowercase().contains(q)
                || p.slug.to_ascii_lowercase().contains(q)
                || p.fabric_type
                    .as_deref()
                    .map(|f| f.to_ascii_lowercase().contains(q))
                    .unwrap_or(false)
                || p.variants
                    .iter()
                    .any(|v| v.sku.to_ascii_lowercase().contains(q));
            if !matches_product {
                return false;
            }
        }
        if let Some(cid) = category_filter {
            if p.category_id != Some(cid) {
                return false;
            }
        }
        if let Some(ref fab) = fabric_filter {
            if p.fabric_type
                .as_deref()
                .map(|f| f.to_ascii_uppercase())
                .as_deref()
                != Some(fab.as_str())
            {
                return false;
            }
        }
        match stock_filter.as_str() {
            "IN_STOCK" => p.is_active && p.total_stock > i64::from(LOW_STOCK_THRESHOLD),
            "LOW" => {
                p.is_active
                    && p.variant_count > 0
                    && p.low_stock_variant_count > 0
            }
            "OUT" => {
                p.is_active
                    && (p.total_stock == 0
                        || p.variants.iter().any(|v| v.stock_quantity <= 0))
            }
            "ARCHIVED" => !p.is_active,
            _ => true,
        }
    });

    // Sorting
    match query
        .sort
        .as_deref()
        .map(|s| s.trim().to_ascii_uppercase())
        .unwrap_or_else(|| "NEWEST".to_string())
        .as_str()
    {
        "PRICE_ASC" => dtos.sort_by(|a, b| a.sale_price.total_cmp(&b.sale_price)),
        "PRICE_DESC" => dtos.sort_by(|a, b| b.sale_price.total_cmp(&a.sale_price)),
        "STOCK_ASC" => dtos.sort_by_key(|p| p.total_stock),
        _ => dtos.sort_by(|a, b| b.created_at.cmp(&a.created_at)),
    }

    let pagination = build_pagination(dtos.len() as u64, requested_page, limit);
    let offset = ((pagination.page - 1) * pagination.limit) as usize;
    let items: Vec<ProductListItemDto> = dtos
        .into_iter()
        .skip(offset)
        .take(pagination.limit as usize)
        .collect();

    Ok(Json(ProductsListResponseDto {
        success: true,
        kpi_cards,
        items,
        pagination,
    }))
}

/// GET /api/admin/products/{id}
pub async fn get_product_detail(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
) -> Result<Json<ProductMutationResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let model = Products::find_by_id(id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "product lookup", false))?
        .ok_or_else(|| not_found("Product not found."))?;
    let dto = load_single_product_dto(&state.db, model).await?;
    Ok(Json(ProductMutationResponseDto {
        success: true,
        action: "updated",
        message: "Product fetched.".to_string(),
        data: dto,
    }))
}

#[derive(Debug, Default, serde::Deserialize)]
struct InitialColorSpec {
    color_name: String,
    color_hex: String,
    stock_quantity: Option<i32>,
}

#[derive(Default)]
struct ParsedProductUpsert {
    id: Option<Uuid>,
    pd_name: Option<String>,
    slug: Option<String>,
    category_id: Option<Option<Uuid>>,
    fabric_type: Option<Option<String>>,
    product_detail: Option<Option<String>>,
    mrp: Option<f64>,
    sale_price: Option<f64>,
    default_length_value: Option<Option<f64>>,
    default_length_unit: Option<Option<String>>,
    default_width_value: Option<Option<f64>>,
    default_width_unit: Option<Option<String>>,
    is_active: Option<bool>,
    pd_image_url: Option<String>,
    gallery_uploads: Vec<String>,
    video_upload_url: Option<String>,
    video_thumbnail_url: Option<String>,
    remove_media_ids: Vec<Uuid>,
    initial_colors: Vec<InitialColorSpec>,
}

/// POST /api/admin/products
/// Unified create/update upsert endpoint supporting BOTH `multipart/form-data`
/// (primary image, gallery images, video + paired thumbnail) AND `application/json`.
pub async fn upsert_product(
    State(state): State<AppState>,
    request: Request,
) -> Result<(StatusCode, Json<ProductMutationResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let content_type = request
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    let mut parsed = ParsedProductUpsert::default();

    if content_type.contains("multipart/form-data") {
        let mut multipart = Multipart::from_request(request, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid multipart form data: {e}"), None))?;

        while let Some(field) = multipart
            .next_field()
            .await
            .map_err(|e| bad_request(format!("Failed to read form field: {e}"), None))?
        {
            let name = field.name().unwrap_or("").to_string();
            let has_file = field
                .file_name()
                .map(|f| !f.trim().is_empty())
                .unwrap_or(false);

            if has_file {
                match name.as_str() {
                    "pd_image" => {
                        let (_, url) = save_catalog_media(field, "products", false)
                            .await
                            .map_err(|msg| bad_request(msg, Some("pd_image")))?;
                        parsed.pd_image_url = Some(url);
                    }
                    "gallery_images" | "gallery_image" => {
                        let (_, url) = save_catalog_media(field, "products/gallery", false)
                            .await
                            .map_err(|msg| bad_request(msg, Some("gallery_images")))?;
                        parsed.gallery_uploads.push(url);
                    }
                    "video_file" | "video" => {
                        let (mt, url) = save_catalog_media(field, "products/videos", true)
                            .await
                            .map_err(|msg| bad_request(msg, Some("video_file")))?;
                        if mt != "video" {
                            return Err(bad_request(
                                "Please upload a valid MP4, WEBM, or MOV video file.",
                                Some("video_file"),
                            ));
                        }
                        parsed.video_upload_url = Some(url);
                    }
                    "video_thumbnail" | "thumbnail_file" => {
                        let (_, url) = save_catalog_media(field, "products/thumbnails", false)
                            .await
                            .map_err(|msg| bad_request(msg, Some("video_thumbnail")))?;
                        parsed.video_thumbnail_url = Some(url);
                    }
                    _ => {}
                }
                continue;
            }

            let val = field.text().await.unwrap_or_default().trim().to_string();
            match name.as_str() {
                "id" => {
                    if !val.is_empty() {
                        parsed.id = Some(
                            Uuid::parse_str(&val)
                                .map_err(|_| bad_request("Invalid product id UUID.", Some("id")))?,
                        );
                    }
                }
                "pd_name" | "name" => parsed.pd_name = Some(val),
                "slug" => parsed.slug = Some(val),
                "category_id" => {
                    if val.is_empty() {
                        parsed.category_id = Some(None);
                    } else {
                        let cid = Uuid::parse_str(&val).map_err(|_| {
                            bad_request("Invalid category_id UUID.", Some("category_id"))
                        })?;
                        parsed.category_id = Some(Some(cid));
                    }
                }
                "fabric_type" => {
                    parsed.fabric_type = if val.is_empty() {
                        Some(None)
                    } else {
                        Some(Some(val.to_ascii_uppercase()))
                    };
                }
                "product_detail" => {
                    parsed.product_detail = if val.is_empty() {
                        Some(None)
                    } else {
                        Some(Some(val))
                    };
                }
                "mrp" => {
                    if !val.is_empty() {
                        parsed.mrp = Some(
                            val.parse::<f64>()
                                .map_err(|_| bad_request("MRP must be a valid number.", Some("mrp")))?,
                        );
                    }
                }
                "sale_price" => {
                    if !val.is_empty() {
                        parsed.sale_price = Some(val.parse::<f64>().map_err(|_| {
                            bad_request("Sale price must be a valid number.", Some("sale_price"))
                        })?);
                    }
                }
                "default_length_value" => {
                    if val.is_empty() {
                        parsed.default_length_value = Some(None);
                    } else {
                        parsed.default_length_value = Some(Some(val.parse::<f64>().map_err(|_| {
                            bad_request("Length must be a number.", Some("default_length_value"))
                        })?));
                    }
                }
                "default_length_unit" => {
                    parsed.default_length_unit = if val.is_empty() {
                        Some(None)
                    } else {
                        Some(Some(val))
                    };
                }
                "default_width_value" => {
                    if val.is_empty() {
                        parsed.default_width_value = Some(None);
                    } else {
                        parsed.default_width_value = Some(Some(val.parse::<f64>().map_err(|_| {
                            bad_request("Width must be a number.", Some("default_width_value"))
                        })?));
                    }
                }
                "default_width_unit" => {
                    parsed.default_width_unit = if val.is_empty() {
                        Some(None)
                    } else {
                        Some(Some(val))
                    };
                }
                "is_active" => {
                    if !val.is_empty() {
                        parsed.is_active = Some(matches!(
                            val.to_ascii_lowercase().as_str(),
                            "true" | "1" | "yes" | "on"
                        ));
                    }
                }
                "pd_image_url" => {
                    if !val.is_empty() && parsed.pd_image_url.is_none() {
                        parsed.pd_image_url = Some(val);
                    }
                }
                "video_thumbnail_url" => {
                    if !val.is_empty() && parsed.video_thumbnail_url.is_none() {
                        parsed.video_thumbnail_url = Some(val);
                    }
                }
                "remove_media_ids" => {
                    for part in val.split(',') {
                        let trimmed = part.trim();
                        if !trimmed.is_empty() {
                            if let Ok(mid) = Uuid::parse_str(trimmed) {
                                parsed.remove_media_ids.push(mid);
                            }
                        }
                    }
                }
                "initial_colors" => {
                    if !val.is_empty() {
                        let colors: Vec<InitialColorSpec> = serde_json::from_str(&val).map_err(|e| {
                            bad_request(
                                format!("Invalid initial_colors JSON array: {e}"),
                                Some("initial_colors"),
                            )
                        })?;
                        parsed.initial_colors = colors;
                    }
                }
                _ => {}
            }
        }
    } else {
        #[derive(serde::Deserialize)]
        struct JsonUpsertProduct {
            id: Option<Uuid>,
            pd_name: Option<String>,
            slug: Option<String>,
            category_id: Option<Uuid>,
            fabric_type: Option<String>,
            product_detail: Option<String>,
            mrp: Option<f64>,
            sale_price: Option<f64>,
            default_length_value: Option<f64>,
            default_length_unit: Option<String>,
            default_width_value: Option<f64>,
            default_width_unit: Option<String>,
            is_active: Option<bool>,
            pd_image: Option<String>,
            remove_media_ids: Option<Vec<Uuid>>,
            initial_colors: Option<Vec<InitialColorSpec>>,
        }
        let Json(dto) = Json::<JsonUpsertProduct>::from_request(request, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid JSON payload: {e}"), None))?;

        parsed.id = dto.id;
        parsed.pd_name = dto.pd_name;
        parsed.slug = dto.slug;
        parsed.category_id = dto.category_id.map(Some);
        parsed.fabric_type = dto.fabric_type.map(|f| {
            let t = f.trim().to_ascii_uppercase();
            if t.is_empty() { None } else { Some(t) }
        });
        parsed.product_detail = dto.product_detail.map(|d| {
            let t = d.trim().to_string();
            if t.is_empty() { None } else { Some(t) }
        });
        parsed.mrp = dto.mrp;
        parsed.sale_price = dto.sale_price;
        parsed.default_length_value = dto.default_length_value.map(Some);
        parsed.default_length_unit = dto.default_length_unit.map(Some);
        parsed.default_width_value = dto.default_width_value.map(Some);
        parsed.default_width_unit = dto.default_width_unit.map(Some);
        parsed.is_active = dto.is_active;
        parsed.pd_image_url = dto.pd_image.filter(|s| !s.trim().is_empty());
        if let Some(ids) = dto.remove_media_ids {
            parsed.remove_media_ids = ids;
        }
        if let Some(colors) = dto.initial_colors {
            parsed.initial_colors = colors;
        }
    }

    let now = Utc::now().into();

    // Validate category existence if provided
    if let Some(Some(cid)) = parsed.category_id {
        let cat_exists = ProductCategories::find_by_id(cid)
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "category verification", false))?;
        if cat_exists.is_none() {
            return Err(bad_request(
                "Selected category no longer exists. Please refresh and choose another category.",
                Some("category_id"),
            ));
        }
    }

    let (saved_model, action, status) = if let Some(product_id) = parsed.id {
        // UPDATE existing product
        let existing = Products::find_by_id(product_id)
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "product lookup", false))?
            .ok_or_else(|| not_found("Product to update was not found."))?;

        let next_mrp = parsed.mrp.unwrap_or_else(|| decimal_to_f64(existing.mrp));
        let next_sale = parsed
            .sale_price
            .unwrap_or_else(|| decimal_to_f64(existing.sale_price));
        if next_mrp < 0.0 || next_sale < 0.0 {
            return Err(bad_request("MRP and Sale Price must be zero or positive.", Some("sale_price")));
        }
        if next_sale > next_mrp {
            return Err(bad_request(
                "Sale price cannot be greater than MRP.",
                Some("sale_price"),
            ));
        }

        let mut active: products::ActiveModel = existing.into();
        if let Some(name) = parsed.pd_name {
            if name.trim().is_empty() {
                return Err(bad_request("Product name cannot be empty.", Some("pd_name")));
            }
            active.pd_name = Set(name.trim().to_string());
        }
        if let Some(slug_raw) = parsed.slug {
            let norm = normalize_slug(&slug_raw);
            if norm.is_empty() {
                return Err(bad_request("URL slug cannot be empty.", Some("slug")));
            }
            active.slug = Set(norm);
        }
        if let Some(cid_opt) = parsed.category_id {
            active.category_id = Set(cid_opt);
        }
        if let Some(fab_opt) = parsed.fabric_type {
            active.fabric_type = Set(fab_opt);
        }
        if let Some(detail_opt) = parsed.product_detail {
            active.product_detail = Set(detail_opt);
        }
        if parsed.mrp.is_some() {
            active.mrp = Set(parse_decimal(next_mrp, "mrp")?);
        }
        if parsed.sale_price.is_some() {
            active.sale_price = Set(parse_decimal(next_sale, "sale_price")?);
        }
        if let Some(lv_opt) = parsed.default_length_value {
            let dec = match lv_opt {
                Some(v) if v <= 0.0 => {
                    return Err(bad_request("Default length must be greater than zero.", Some("default_length_value")));
                }
                Some(v) => Some(parse_decimal(v, "default_length_value")?),
                None => None,
            };
            active.default_length_value = Set(dec);
        }
        if let Some(lu_opt) = parsed.default_length_unit {
            active.default_length_unit = Set(lu_opt);
        }
        if let Some(wv_opt) = parsed.default_width_value {
            let dec = match wv_opt {
                Some(v) if v <= 0.0 => {
                    return Err(bad_request("Default width must be greater than zero.", Some("default_width_value")));
                }
                Some(v) => Some(parse_decimal(v, "default_width_value")?),
                None => None,
            };
            active.default_width_value = Set(dec);
        }
        if let Some(wu_opt) = parsed.default_width_unit {
            active.default_width_unit = Set(wu_opt);
        }
        if let Some(img) = parsed.pd_image_url {
            active.pd_image = Set(img);
        }
        if let Some(is_act) = parsed.is_active {
            active.is_active = Set(is_act);
            active.archived_at = Set(if is_act { None } else { Some(now) });
        }
        active.updated_at = Set(now);

        let updated = active
            .update(&state.db)
            .await
            .map_err(|e| map_db_error(e, "product update", false))?;
        (updated, "updated", StatusCode::OK)
    } else {
        // CREATE new product
        let name = parsed
            .pd_name
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| bad_request("Product name is required.", Some("pd_name")))?;

        let raw_slug = parsed
            .slug
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| name.clone());
        let slug = normalize_slug(&raw_slug);
        if slug.is_empty() {
            return Err(bad_request("A valid URL slug is required.", Some("slug")));
        }

        let mrp = parsed
            .mrp
            .ok_or_else(|| bad_request("MRP is required.", Some("mrp")))?;
        let sale = parsed
            .sale_price
            .ok_or_else(|| bad_request("Sale price is required.", Some("sale_price")))?;
        if mrp < 0.0 || sale < 0.0 {
            return Err(bad_request("MRP and Sale Price must be zero or positive.", Some("sale_price")));
        }
        if sale > mrp {
            return Err(bad_request(
                "Sale price cannot be greater than MRP.",
                Some("sale_price"),
            ));
        }

        let pd_image = parsed.pd_image_url.ok_or_else(|| {
            bad_request("Primary product image upload is required.", Some("pd_image"))
        })?;

        let def_lv = match parsed.default_length_value.flatten() {
            Some(v) if v <= 0.0 => {
                return Err(bad_request("Default length must be greater than zero.", Some("default_length_value")));
            }
            Some(v) => Some(parse_decimal(v, "default_length_value")?),
            None => None,
        };
        let def_wv = match parsed.default_width_value.flatten() {
            Some(v) if v <= 0.0 => {
                return Err(bad_request("Default width must be greater than zero.", Some("default_width_value")));
            }
            Some(v) => Some(parse_decimal(v, "default_width_value")?),
            None => None,
        };

        let is_active = parsed.is_active.unwrap_or(true);
        let new_model = products::ActiveModel {
            id: Set(Uuid::new_v4()),
            category_id: Set(parsed.category_id.flatten()),
            pd_name: Set(name),
            slug: Set(slug),
            pd_image: Set(pd_image),
            fabric_type: Set(parsed.fabric_type.flatten()),
            product_detail: Set(parsed.product_detail.flatten()),
            mrp: Set(parse_decimal(mrp, "mrp")?),
            sale_price: Set(parse_decimal(sale, "sale_price")?),
            default_length_value: Set(def_lv),
            default_length_unit: Set(parsed.default_length_unit.flatten().or_else(|| Some("m".to_string()))),
            default_width_value: Set(def_wv),
            default_width_unit: Set(parsed.default_width_unit.flatten().or_else(|| Some("in".to_string()))),
            is_active: Set(is_active),
            archived_at: Set(if is_active { None } else { Some(now) }),
            created_at: Set(now),
            updated_at: Set(now),
        };

        let inserted = new_model
            .insert(&state.db)
            .await
            .map_err(|e| map_db_error(e, "product creation", false))?;
        (inserted, "created", StatusCode::CREATED)
    };

    // Remove requested media rows (scoped strictly to this product)
    if !parsed.remove_media_ids.is_empty() {
        let _ = ProductMedia::delete_many()
            .filter(product_media::Column::ProductId.eq(saved_model.id))
            .filter(product_media::Column::Id.is_in(parsed.remove_media_ids))
            .exec(&state.db)
            .await;
    }

    // Current max display_order
    let existing_media_count = ProductMedia::find()
        .filter(product_media::Column::ProductId.eq(saved_model.id))
        .count(&state.db)
        .await
        .unwrap_or(0) as i32;
    let mut order_idx = existing_media_count;

    // Insert uploaded gallery images
    for url in parsed.gallery_uploads {
        let media_row = product_media::ActiveModel {
            id: Set(Uuid::new_v4()),
            product_id: Set(saved_model.id),
            media_type: Set("image".to_string()),
            url: Set(url),
            thumbnail_url: Set(None),
            display_order: Set(order_idx),
            created_at: Set(now),
            updated_at: Set(now),
        };
        media_row
            .insert(&state.db)
            .await
            .map_err(|e| map_db_error(e, "product gallery image save", false))?;
        order_idx = order_idx.saturating_add(1);
    }

    // Insert uploaded video (+ paired thumbnail)
    if let Some(video_url) = parsed.video_upload_url {
        let media_row = product_media::ActiveModel {
            id: Set(Uuid::new_v4()),
            product_id: Set(saved_model.id),
            media_type: Set("video".to_string()),
            url: Set(video_url),
            thumbnail_url: Set(parsed.video_thumbnail_url),
            display_order: Set(order_idx),
            created_at: Set(now),
            updated_at: Set(now),
        };
        media_row
            .insert(&state.db)
            .await
            .map_err(|e| map_db_error(e, "product video save", false))?;
    }

    // Insert any newly added inline colour swatches as real `product_variants` rows
    if !parsed.initial_colors.is_empty() {
        let existing_vars = ProductVariants::find()
            .filter(product_variants::Column::ProductId.eq(saved_model.id))
            .all(&state.db)
            .await
            .unwrap_or_default();

        let fab_prefix = saved_model
            .fabric_type
            .as_deref()
            .map(|f| {
                f.chars()
                    .filter(|c| c.is_ascii_alphanumeric())
                    .take(3)
                    .collect::<String>()
                    .to_ascii_uppercase()
            })
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "FAB".to_string());

        let dim_label = format_dimension_label(
            saved_model.default_length_value.map(decimal_to_f64),
            saved_model.default_length_unit.as_deref(),
            saved_model.default_width_value.map(decimal_to_f64),
            saved_model.default_width_unit.as_deref(),
        );

        let len_code = saved_model
            .default_length_value
            .map(|d| {
                let s = format_num_compact(decimal_to_f64(d)).replace('.', "");
                format!("{s}{}", saved_model.default_length_unit.as_deref().unwrap_or("m").to_ascii_uppercase())
            })
            .unwrap_or_else(|| "STD".to_string());

        for spec in parsed.initial_colors {
            let cname = spec.color_name.trim().to_string();
            let chex = spec.color_hex.trim().to_ascii_uppercase();
            if cname.is_empty() || chex.is_empty() {
                continue;
            }
            let exists = existing_vars.iter().any(|v| {
                v.color_hex
                    .as_deref()
                    .is_some_and(|h| h.eq_ignore_ascii_case(&chex))
                    || v.color_name
                        .as_deref()
                        .is_some_and(|n| n.eq_ignore_ascii_case(&cname))
            });
            if exists {
                continue;
            }

            let clr_code: String = cname
                .chars()
                .filter(|c| c.is_ascii_alphanumeric())
                .take(3)
                .collect::<String>()
                .to_ascii_uppercase();
            let suffix = &Uuid::new_v4().simple().to_string()[..4].to_ascii_uppercase();
            let sku = format!(
                "LF-{fab_prefix}-{}-{len_code}-{suffix}",
                if clr_code.is_empty() { "CLR" } else { &clr_code }
            );

            let v_row = product_variants::ActiveModel {
                id: Set(Uuid::new_v4()),
                product_id: Set(saved_model.id),
                color_name: Set(Some(cname)),
                color_hex: Set(Some(chex)),
                cut_length_label: Set(dim_label.clone()),
                sku: Set(sku),
                price_override: Set(None),
                stock_quantity: Set(spec.stock_quantity.unwrap_or(10).max(0)),
                length_value: Set(saved_model.default_length_value),
                length_unit: Set(saved_model.default_length_unit.clone()),
                width_value: Set(saved_model.default_width_value),
                width_unit: Set(saved_model.default_width_unit.clone()),
                created_at: Set(now),
                updated_at: Set(now),
            };
            v_row
                .insert(&state.db)
                .await
                .map_err(|e| map_db_error(e, "product colour variant creation", false))?;
        }
    }

    let dto = load_single_product_dto(&state.db, saved_model).await?;
    let message = if action == "created" {
        "Product created successfully.".to_string()
    } else {
        "Product updated successfully.".to_string()
    };

    Ok((
        status,
        Json(ProductMutationResponseDto {
            success: true,
            action,
            message,
            data: dto,
        }),
    ))
}

/// POST /api/admin/products/{id}/archive
pub async fn set_product_active(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
    Json(payload): Json<ArchiveToggleDto>,
) -> Result<Json<ProductMutationResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let existing = Products::find_by_id(id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "product lookup", false))?
        .ok_or_else(|| not_found("Product not found."))?;

    let now = Utc::now().into();
    let mut active: products::ActiveModel = existing.into();
    active.is_active = Set(payload.is_active);
    active.archived_at = Set(if payload.is_active { None } else { Some(now) });
    active.updated_at = Set(now);

    let updated = active
        .update(&state.db)
        .await
        .map_err(|e| map_db_error(e, "product archive status", false))?;
    let dto = load_single_product_dto(&state.db, updated).await?;

    Ok(Json(ProductMutationResponseDto {
        success: true,
        action: "updated",
        message: if payload.is_active {
            "Product restored to active catalog.".to_string()
        } else {
            "Product archived and hidden from storefront.".to_string()
        },
        data: dto,
    }))
}

/// DELETE /api/admin/products/{id}
pub async fn delete_product(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiErrorResponse>)> {
    let existing = Products::find_by_id(id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "product lookup", true))?
        .ok_or_else(|| not_found("Product not found."))?;

    let order_refs = OrderItems::find()
        .filter(order_items::Column::ProductId.eq(id))
        .count(&state.db)
        .await
        .map_err(|e| map_db_error(e, "order item reference check", true))?;

    if order_refs > 0 {
        return Err(conflict(
            format!(
                "Cannot delete '{}' because {order_refs} order item(s) reference it (ON DELETE RESTRICT). Archive the product instead to preserve order history.",
                existing.pd_name
            ),
            None,
            Some(true),
        ));
    }

    Products::delete_by_id(id)
        .exec(&state.db)
        .await
        .map_err(|e| map_db_error(e, "product deletion", true))?;

    Ok(Json(serde_json::json!({
        "success": true,
        "message": format!("Deleted '{}' and its associated variants/media.", existing.pd_name)
    })))
}

/// POST /api/admin/products/bulk-delete
pub async fn bulk_delete_products(
    State(state): State<AppState>,
    Json(payload): Json<BulkDeleteDto>,
) -> Result<Json<BulkDeleteResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    if payload.ids.is_empty() {
        return Err(bad_request("Select at least one product to delete.", Some("ids")));
    }

    let mut deleted_count = 0usize;
    let mut blocked = Vec::new();

    for pid in payload.ids {
        let Some(prod) = Products::find_by_id(pid)
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "bulk product lookup", true))?
        else {
            continue;
        };

        let order_refs = OrderItems::find()
            .filter(order_items::Column::ProductId.eq(pid))
            .count(&state.db)
            .await
            .unwrap_or(0);

        if order_refs > 0 {
            blocked.push(BlockedDeleteItemDto {
                id: pid,
                name: prod.pd_name,
                reason: format!("Referenced by {order_refs} order item(s). Archive instead."),
                can_archive: true,
            });
            continue;
        }

        match Products::delete_by_id(pid).exec(&state.db).await {
            Ok(_) => deleted_count += 1,
            Err(err) => {
                let (_, Json(mapped)) = map_db_error(err, "bulk product deletion", true);
                blocked.push(BlockedDeleteItemDto {
                    id: pid,
                    name: prod.pd_name,
                    reason: mapped.message,
                    can_archive: mapped.can_archive.unwrap_or(false),
                });
            }
        }
    }

    let message = if blocked.is_empty() {
        format!("Deleted {deleted_count} product(s).")
    } else {
        format!(
            "Deleted {deleted_count} product(s); {} blocked by database integrity rules.",
            blocked.len()
        )
    };

    Ok(Json(BulkDeleteResponseDto {
        success: true,
        deleted_count,
        blocked,
        message,
    }))
}

// =============================================================================
// VARIANTS
// =============================================================================

/// POST /api/admin/variants
/// Unified create/update upsert endpoint for `product_variants`.
pub async fn upsert_variant(
    State(state): State<AppState>,
    Json(payload): Json<UpsertVariantDto>,
) -> Result<(StatusCode, Json<VariantMutationResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let sku = payload.sku.trim().to_ascii_uppercase();
    if sku.is_empty() {
        return Err(bad_request("SKU code is required.", Some("sku")));
    }
    if payload.stock_quantity < 0 {
        return Err(bad_request("Stock quantity cannot be negative.", Some("stock_quantity")));
    }
    if let Some(p) = payload.price_override {
        if p < 0.0 {
            return Err(bad_request("Price override cannot be negative.", Some("price_override")));
        }
    }
    if let Some(lv) = payload.length_value {
        if lv <= 0.0 {
            return Err(bad_request("Length must be greater than zero.", Some("length_value")));
        }
    }
    if let Some(wv) = payload.width_value {
        if wv <= 0.0 {
            return Err(bad_request("Width (Panna) must be greater than zero.", Some("width_value")));
        }
    }

    let parent = Products::find_by_id(payload.product_id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "parent product lookup", false))?
        .ok_or_else(|| bad_request("Parent product does not exist.", Some("product_id")))?;
    let base_sale = decimal_to_f64(parent.sale_price);

    let len_dec = match payload.length_value {
        Some(v) => Some(parse_decimal(v, "length_value")?),
        None => None,
    };
    let wid_dec = match payload.width_value {
        Some(v) => Some(parse_decimal(v, "width_value")?),
        None => None,
    };
    let price_dec = match payload.price_override {
        Some(v) => Some(parse_decimal(v, "price_override")?),
        None => None,
    };

    let len_unit = payload
        .length_unit
        .map(|u| u.trim().to_string())
        .filter(|u| !u.is_empty())
        .or_else(|| Some("m".to_string()));
    let wid_unit = payload
        .width_unit
        .map(|u| u.trim().to_string())
        .filter(|u| !u.is_empty())
        .or_else(|| Some("in".to_string()));

    let cut_label = payload
        .cut_length_label
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| {
            format_dimension_label(
                payload.length_value,
                len_unit.as_deref(),
                payload.width_value,
                wid_unit.as_deref(),
            )
        });

    let color_name = payload
        .color_name
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let color_hex = payload
        .color_hex
        .map(|s| s.trim().to_ascii_uppercase())
        .filter(|s| !s.is_empty());
    let now = Utc::now().into();

    let (saved, action, status) = if let Some(vid) = payload.id {
        let existing = ProductVariants::find_by_id(vid)
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "variant lookup", false))?
            .ok_or_else(|| not_found("Variant not found."))?;
        let mut active: product_variants::ActiveModel = existing.into();
        active.product_id = Set(payload.product_id);
        active.color_name = Set(color_name);
        active.color_hex = Set(color_hex);
        active.length_value = Set(len_dec);
        active.length_unit = Set(len_unit);
        active.width_value = Set(wid_dec);
        active.width_unit = Set(wid_unit);
        active.cut_length_label = Set(cut_label);
        active.sku = Set(sku);
        active.price_override = Set(price_dec);
        active.stock_quantity = Set(payload.stock_quantity);
        active.updated_at = Set(now);

        let updated = active
            .update(&state.db)
            .await
            .map_err(|e| map_db_error(e, "variant update", false))?;
        (updated, "updated", StatusCode::OK)
    } else {
        let new_var = product_variants::ActiveModel {
            id: Set(Uuid::new_v4()),
            product_id: Set(payload.product_id),
            color_name: Set(color_name),
            color_hex: Set(color_hex),
            length_value: Set(len_dec),
            length_unit: Set(len_unit),
            width_value: Set(wid_dec),
            width_unit: Set(wid_unit),
            cut_length_label: Set(cut_label),
            sku: Set(sku),
            price_override: Set(price_dec),
            stock_quantity: Set(payload.stock_quantity),
            created_at: Set(now),
            updated_at: Set(now),
        };
        let inserted = new_var
            .insert(&state.db)
            .await
            .map_err(|e| map_db_error(e, "variant creation", false))?;
        (inserted, "created", StatusCode::CREATED)
    };

    Ok((
        status,
        Json(VariantMutationResponseDto {
            success: true,
            action,
            message: if action == "created" {
                "Variant SKU created.".to_string()
            } else {
                "Variant SKU updated.".to_string()
            },
            data: variant_to_dto(saved, base_sale),
        }),
    ))
}

/// POST /api/admin/variants/bulk-stock
pub async fn bulk_update_variant_stock(
    State(state): State<AppState>,
    Json(payload): Json<BulkStockUpdateDto>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiErrorResponse>)> {
    if payload.updates.is_empty() {
        return Err(bad_request("No variant stock updates supplied.", Some("updates")));
    }
    let txn = state
        .db
        .begin()
        .await
        .map_err(|e| map_db_error(e, "stock update transaction", false))?;
    let now = Utc::now().into();
    let mut updated_count = 0usize;

    for item in payload.updates {
        if item.stock_quantity < 0 {
            let _ = txn.rollback().await;
            return Err(bad_request("Stock quantity cannot be negative.", Some("stock_quantity")));
        }
        if let Some(existing) = ProductVariants::find_by_id(item.id)
            .one(&txn)
            .await
            .map_err(|e| map_db_error(e, "variant lookup", false))?
        {
            let mut active: product_variants::ActiveModel = existing.into();
            active.stock_quantity = Set(item.stock_quantity);
            active.updated_at = Set(now);
            active
                .update(&txn)
                .await
                .map_err(|e| map_db_error(e, "variant stock update", false))?;
            updated_count += 1;
        }
    }

    txn.commit()
        .await
        .map_err(|e| map_db_error(e, "stock update commit", false))?;

    Ok(Json(serde_json::json!({
        "success": true,
        "updated_count": updated_count,
        "message": format!("Saved stock for {updated_count} variant(s).")
    })))
}

/// DELETE /api/admin/variants/{id}
pub async fn delete_variant(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiErrorResponse>)> {
    let existing = ProductVariants::find_by_id(id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "variant lookup", true))?
        .ok_or_else(|| not_found("Variant not found."))?;

    ProductVariants::delete_by_id(id)
        .exec(&state.db)
        .await
        .map_err(|e| map_db_error(e, "variant deletion", true))?;

    Ok(Json(serde_json::json!({
        "success": true,
        "message": format!("Deleted variant SKU '{}'.", existing.sku)
    })))
}

// =============================================================================
// CATEGORIES
// =============================================================================

/// GET /api/admin/categories
pub async fn list_categories(
    Query(query): Query<SimpleListQuery>,
    State(state): State<AppState>,
) -> Result<Json<CategoriesListResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let limit = query.limit.unwrap_or(10).clamp(1, 100);
    let requested_page = query.page.unwrap_or(1).max(1);

    let cats = ProductCategories::find()
        .order_by_desc(product_categories::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "categories list", false))?;

    let all_products = Products::find()
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "products count by category", false))?;

    let mut counts: HashMap<Uuid, i64> = HashMap::new();
    for p in all_products {
        if let Some(cid) = p.category_id {
            let entry = counts.entry(cid).or_insert(0);
            *entry = entry.saturating_add(1);
        }
    }

    let search_q = query
        .search
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty());

    let mut dtos: Vec<CategoryDto> = cats
        .into_iter()
        .filter(|c| {
            let Some(ref q) = search_q else { return true };
            c.title
                .as_deref()
                .map(|t| t.to_ascii_lowercase().contains(q))
                .unwrap_or(false)
                || c.slug.to_ascii_lowercase().contains(q)
                || c.subtitle
                    .as_deref()
                    .map(|s| s.to_ascii_lowercase().contains(q))
                    .unwrap_or(false)
        })
        .map(|c| {
            let cid = c.id;
            CategoryDto {
                id: cid,
                title: c.title,
                subtitle: c.subtitle,
                slug: c.slug,
                is_active: c.is_active,
                image_video: c.image_video,
                display_type: c.display_type,
                product_count: *counts.get(&cid).unwrap_or(&0),
                created_at: c.created_at.to_utc(),
                updated_at: c.updated_at.to_utc(),
            }
        })
        .collect();

    let pagination = build_pagination(dtos.len() as u64, requested_page, limit);
    let offset = ((pagination.page - 1) * pagination.limit) as usize;
    let items: Vec<CategoryDto> = dtos
        .drain(..)
        .skip(offset)
        .take(pagination.limit as usize)
        .collect();

    Ok(Json(CategoriesListResponseDto {
        success: true,
        items,
        pagination,
    }))
}

/// POST /api/admin/categories
/// Unified create/update upsert endpoint supporting multipart cover upload or JSON.
pub async fn upsert_category(
    State(state): State<AppState>,
    request: Request,
) -> Result<(StatusCode, Json<CategoryMutationResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let content_type = request
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    let mut id: Option<Uuid> = None;
    let mut title: Option<String> = None;
    let mut subtitle: Option<Option<String>> = None;
    let mut slug: Option<String> = None;
    let mut display_type: Option<String> = None;
    let mut is_active: Option<bool> = None;
    let mut image_video: Option<Option<String>> = None;

    if content_type.contains("multipart/form-data") {
        let mut multipart = Multipart::from_request(request, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid multipart form data: {e}"), None))?;

        while let Some(field) = multipart
            .next_field()
            .await
            .map_err(|e| bad_request(format!("Failed to read form field: {e}"), None))?
        {
            let name = field.name().unwrap_or("").to_string();
            let has_file = field
                .file_name()
                .map(|f| !f.trim().is_empty())
                .unwrap_or(false);

            if has_file && (name == "image_video" || name == "cover") {
                let (_, url) = save_catalog_media(field, "categories", true)
                    .await
                    .map_err(|msg| bad_request(msg, Some("image_video")))?;
                image_video = Some(Some(url));
                continue;
            }

            let val = field.text().await.unwrap_or_default().trim().to_string();
            match name.as_str() {
                "id" if !val.is_empty() => {
                    id = Some(
                        Uuid::parse_str(&val)
                            .map_err(|_| bad_request("Invalid category id UUID.", Some("id")))?,
                    );
                }
                "title" => title = Some(val),
                "subtitle" => {
                    subtitle = if val.is_empty() { Some(None) } else { Some(Some(val)) };
                }
                "slug" => slug = Some(val),
                "display_type" if !val.is_empty() => display_type = Some(val.to_ascii_lowercase()),
                "is_active" if !val.is_empty() => {
                    is_active = Some(matches!(
                        val.to_ascii_lowercase().as_str(),
                        "true" | "1" | "yes" | "on"
                    ));
                }
                "image_video_url" => {
                    if image_video.is_none() && !val.is_empty() {
                        image_video = Some(Some(val));
                    }
                }
                _ => {}
            }
        }
    } else {
        #[derive(serde::Deserialize)]
        struct JsonCategory {
            id: Option<Uuid>,
            title: Option<String>,
            subtitle: Option<String>,
            slug: Option<String>,
            display_type: Option<String>,
            is_active: Option<bool>,
            image_video: Option<String>,
        }
        let Json(dto) = Json::<JsonCategory>::from_request(request, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid JSON payload: {e}"), None))?;

        id = dto.id;
        title = dto.title;
        subtitle = dto.subtitle.map(|s| {
            let t = s.trim().to_string();
            if t.is_empty() { None } else { Some(t) }
        });
        slug = dto.slug;
        display_type = dto.display_type.map(|d| d.trim().to_ascii_lowercase());
        is_active = dto.is_active;
        image_video = dto.image_video.map(|u| {
            let t = u.trim().to_string();
            if t.is_empty() { None } else { Some(t) }
        });
    }

    if let Some(ref dt) = display_type {
        if !matches!(dt.as_str(), "permanent" | "scheduled") {
            return Err(bad_request(
                "Display type must be 'permanent' or 'scheduled'.",
                Some("display_type"),
            ));
        }
    }

    let now = Utc::now().into();
    let (saved, action, status) = if let Some(cid) = id {
        let existing = ProductCategories::find_by_id(cid)
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "category lookup", false))?
            .ok_or_else(|| not_found("Category not found."))?;
        let mut active: product_categories::ActiveModel = existing.into();
        if let Some(t) = title {
            if t.trim().is_empty() {
                return Err(bad_request("Category title cannot be empty.", Some("title")));
            }
            active.title = Set(Some(t.trim().to_string()));
        }
        if let Some(sub) = subtitle {
            active.subtitle = Set(sub);
        }
        if let Some(s) = slug {
            let norm = normalize_slug(&s);
            if norm.is_empty() {
                return Err(bad_request("Slug cannot be empty.", Some("slug")));
            }
            active.slug = Set(norm);
        }
        if let Some(dt) = display_type {
            active.display_type = Set(dt);
        }
        if let Some(act) = is_active {
            active.is_active = Set(act);
        }
        if let Some(media) = image_video {
            active.image_video = Set(media);
        }
        active.updated_at = Set(now);

        let updated = active
            .update(&state.db)
            .await
            .map_err(|e| map_db_error(e, "category update", false))?;
        (updated, "updated", StatusCode::OK)
    } else {
        let title_str = title
            .map(|t| t.trim().to_string())
            .filter(|t| !t.is_empty())
            .ok_or_else(|| bad_request("Category title is required.", Some("title")))?;
        let slug_norm = normalize_slug(
            slug.as_deref()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or(&title_str),
        );
        if slug_norm.is_empty() {
            return Err(bad_request("A valid slug is required.", Some("slug")));
        }

        let new_cat = product_categories::ActiveModel {
            id: Set(Uuid::new_v4()),
            title: Set(Some(title_str)),
            subtitle: Set(subtitle.flatten()),
            slug: Set(slug_norm),
            is_active: Set(is_active.unwrap_or(true)),
            image_video: Set(image_video.flatten()),
            display_type: Set(display_type.unwrap_or_else(|| "permanent".to_string())),
            created_at: Set(now),
            updated_at: Set(now),
        };
        let inserted = new_cat
            .insert(&state.db)
            .await
            .map_err(|e| map_db_error(e, "category creation", false))?;
        (inserted, "created", StatusCode::CREATED)
    };

    let product_count = Products::find()
        .filter(products::Column::CategoryId.eq(saved.id))
        .count(&state.db)
        .await
        .unwrap_or(0) as i64;

    Ok((
        status,
        Json(CategoryMutationResponseDto {
            success: true,
            action,
            message: if action == "created" {
                "Category created successfully.".to_string()
            } else {
                "Category updated successfully.".to_string()
            },
            data: CategoryDto {
                id: saved.id,
                title: saved.title,
                subtitle: saved.subtitle,
                slug: saved.slug,
                is_active: saved.is_active,
                image_video: saved.image_video,
                display_type: saved.display_type,
                product_count,
                created_at: saved.created_at.to_utc(),
                updated_at: saved.updated_at.to_utc(),
            },
        }),
    ))
}

/// DELETE /api/admin/categories/{id}
pub async fn delete_category(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiErrorResponse>)> {
    let existing = ProductCategories::find_by_id(id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "category lookup", true))?
        .ok_or_else(|| not_found("Category not found."))?;

    let linked_count = Products::find()
        .filter(products::Column::CategoryId.eq(id))
        .count(&state.db)
        .await
        .unwrap_or(0);

    ProductCategories::delete_by_id(id)
        .exec(&state.db)
        .await
        .map_err(|e| map_db_error(e, "category deletion", true))?;

    let name = existing.title.unwrap_or(existing.slug);
    Ok(Json(serde_json::json!({
        "success": true,
        "message": if linked_count > 0 {
            format!("Deleted category '{name}'. {linked_count} product(s) were unlinked (set to no category).")
        } else {
            format!("Deleted category '{name}'.")
        }
    })))
}

// =============================================================================
// FABRIC TYPES
// =============================================================================

/// GET /api/admin/fabric-types
pub async fn list_fabric_types(
    Query(query): Query<SimpleListQuery>,
    State(state): State<AppState>,
) -> Result<Json<FabricTypesListResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let limit = query.limit.unwrap_or(10).clamp(1, 100);
    let requested_page = query.page.unwrap_or(1).max(1);

    let fabrics = FabricTypes::find()
        .order_by_asc(fabric_types::Column::Name)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "fabric types list", false))?;

    let all_products = Products::find()
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "products count by fabric", false))?;

    let mut counts: HashMap<String, i64> = HashMap::new();
    for p in all_products {
        if let Some(fab) = p.fabric_type {
            let key = fab.trim().to_ascii_uppercase();
            let entry = counts.entry(key).or_insert(0);
            *entry = entry.saturating_add(1);
        }
    }

    let search_q = query
        .search
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty());

    let mut dtos: Vec<FabricTypeDto> = fabrics
        .into_iter()
        .filter(|f| {
            let Some(ref q) = search_q else { return true };
            f.name.to_ascii_lowercase().contains(q)
                || f.sku_prefix.to_ascii_lowercase().contains(q)
                || f.gsm_care_note
                    .as_deref()
                    .map(|n| n.to_ascii_lowercase().contains(q))
                    .unwrap_or(false)
        })
        .map(|f| {
            let wv = f.default_width_value.map(decimal_to_f64);
            let w_label = wv.map(|v| {
                format!(
                    "{} {}",
                    format_num_compact(v),
                    f.default_width_unit.as_deref().unwrap_or("in")
                )
            });
            let count = *counts.get(&f.name.to_ascii_uppercase()).unwrap_or(&0);
            FabricTypeDto {
                id: f.id,
                name: f.name,
                sku_prefix: f.sku_prefix,
                default_width_value: wv,
                default_width_unit: f.default_width_unit,
                default_width_label: w_label,
                gsm_care_note: f.gsm_care_note,
                is_active: f.is_active,
                product_count: count,
                created_at: f.created_at.to_utc(),
                updated_at: f.updated_at.to_utc(),
            }
        })
        .collect();

    let pagination = build_pagination(dtos.len() as u64, requested_page, limit);
    let offset = ((pagination.page - 1) * pagination.limit) as usize;
    let items: Vec<FabricTypeDto> = dtos
        .drain(..)
        .skip(offset)
        .take(pagination.limit as usize)
        .collect();

    Ok(Json(FabricTypesListResponseDto {
        success: true,
        items,
        pagination,
    }))
}

/// POST /api/admin/fabric-types
/// Unified create/update upsert endpoint for dynamic cloth/fabric types.
pub async fn upsert_fabric_type(
    State(state): State<AppState>,
    Json(payload): Json<UpsertFabricTypeDto>,
) -> Result<(StatusCode, Json<FabricTypeMutationResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let name = payload.name.trim().to_ascii_uppercase();
    let sku_prefix = payload.sku_prefix.trim().to_ascii_uppercase();

    if name.is_empty() || name.len() > 80 {
        return Err(bad_request("Fabric type name must be 1–80 characters.", Some("name")));
    }
    if sku_prefix.len() < 2 || sku_prefix.len() > 16 || !sku_prefix.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err(bad_request(
            "SKU prefix must be 2–16 letters or digits (e.g. SLK, KNS).",
            Some("sku_prefix"),
        ));
    }

    let width_dec = match payload.default_width_value {
        Some(v) if v <= 0.0 => {
            return Err(bad_request("Default width (Panna) must be greater than zero.", Some("default_width_value")));
        }
        Some(v) => Some(parse_decimal(v, "default_width_value")?),
        None => None,
    };
    let width_unit = payload
        .default_width_unit
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| Some("in".to_string()));
    let gsm_note = payload
        .gsm_care_note
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let now = Utc::now().into();

    let (saved, action, status) = if let Some(fid) = payload.id {
        let txn = state
            .db
            .begin()
            .await
            .map_err(|e| map_db_error(e, "fabric type transaction", false))?;

        let existing = FabricTypes::find_by_id(fid)
            .one(&txn)
            .await
            .map_err(|e| map_db_error(e, "fabric type lookup", false))?
            .ok_or_else(|| not_found("Fabric type not found."))?;
        let old_name = existing.name.clone();

        let mut active: fabric_types::ActiveModel = existing.into();
        active.name = Set(name.clone());
        active.sku_prefix = Set(sku_prefix);
        active.default_width_value = Set(width_dec);
        active.default_width_unit = Set(width_unit);
        active.gsm_care_note = Set(gsm_note);
        if let Some(act) = payload.is_active {
            active.is_active = Set(act);
        }
        active.updated_at = Set(now);

        let updated = active
            .update(&txn)
            .await
            .map_err(|e| map_db_error(e, "fabric type update", false))?;

        // Keep products.fabric_type synchronized on rename
        if old_name != name {
            use sea_orm::sea_query::Expr;
            Products::update_many()
                .col_expr(products::Column::FabricType, Expr::value(name.clone()))
                .filter(products::Column::FabricType.eq(old_name))
                .exec(&txn)
                .await
                .map_err(|e| map_db_error(e, "syncing products fabric_type", false))?;
        }

        txn.commit()
            .await
            .map_err(|e| map_db_error(e, "fabric type update commit", false))?;
        (updated, "updated", StatusCode::OK)
    } else {
        let new_fab = fabric_types::ActiveModel {
            id: Set(Uuid::new_v4()),
            name: Set(name.clone()),
            sku_prefix: Set(sku_prefix),
            default_width_value: Set(width_dec),
            default_width_unit: Set(width_unit),
            gsm_care_note: Set(gsm_note),
            is_active: Set(payload.is_active.unwrap_or(true)),
            created_at: Set(now),
            updated_at: Set(now),
        };
        let inserted = new_fab
            .insert(&state.db)
            .await
            .map_err(|e| map_db_error(e, "fabric type creation", false))?;
        (inserted, "created", StatusCode::CREATED)
    };

    let product_count = Products::find()
        .filter(products::Column::FabricType.eq(&saved.name))
        .count(&state.db)
        .await
        .unwrap_or(0) as i64;
    let wv = saved.default_width_value.map(decimal_to_f64);
    let w_label = wv.map(|v| {
        format!(
            "{} {}",
            format_num_compact(v),
            saved.default_width_unit.as_deref().unwrap_or("in")
        )
    });

    Ok((
        status,
        Json(FabricTypeMutationResponseDto {
            success: true,
            action,
            message: if action == "created" {
                "Fabric type added.".to_string()
            } else {
                "Fabric type updated.".to_string()
            },
            data: FabricTypeDto {
                id: saved.id,
                name: saved.name,
                sku_prefix: saved.sku_prefix,
                default_width_value: wv,
                default_width_unit: saved.default_width_unit,
                default_width_label: w_label,
                gsm_care_note: saved.gsm_care_note,
                is_active: saved.is_active,
                product_count,
                created_at: saved.created_at.to_utc(),
                updated_at: saved.updated_at.to_utc(),
            },
        }),
    ))
}

/// DELETE /api/admin/fabric-types/{id}
pub async fn delete_fabric_type(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiErrorResponse>)> {
    let existing = FabricTypes::find_by_id(id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "fabric type lookup", true))?
        .ok_or_else(|| not_found("Fabric type not found."))?;

    let used_count = Products::find()
        .filter(products::Column::FabricType.eq(&existing.name))
        .count(&state.db)
        .await
        .map_err(|e| map_db_error(e, "fabric usage check", true))?;

    if used_count > 0 {
        return Err(conflict(
            format!(
                "Cannot delete '{}' because {used_count} product(s) currently use this fabric type. Reassign those products first.",
                existing.name
            ),
            None,
            Some(false),
        ));
    }

    FabricTypes::delete_by_id(id)
        .exec(&state.db)
        .await
        .map_err(|e| map_db_error(e, "fabric type deletion", true))?;

    Ok(Json(serde_json::json!({
        "success": true,
        "message": format!("Deleted fabric type '{}'.", existing.name)
    })))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_slugs_cleanly() {
        assert_eq!(normalize_slug("Banarasi Katan Silk!"), "banarasi-katan-silk");
        assert_eq!(normalize_slug("  chanderi_rose / 2026 "), "chanderi-rose-2026");
    }

    #[test]
    fn formats_dimensions() {
        assert_eq!(
            format_dimension_label(Some(2.5), Some("m"), Some(44.0), Some("in")),
            Some("2.5m × 44in".to_string())
        );
        assert_eq!(format_dimension_label(None, None, Some(42.0), Some("in")), Some("42in width".to_string()));
    }
}
