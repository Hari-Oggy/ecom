use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::Utc;
use sea_orm::{
    prelude::Decimal, ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, QueryOrder, Set,
};
use std::collections::HashMap;
use tower_sessions::Session;
use uuid::Uuid;

use crate::{
    dtos::storefront::{
        CreatePublicEnquiryDto, PublicBannerDto, PublicCategoryDto, PublicEnquiryResponseDto,
        PublicFabricTypeDto, PublicMediaItemDto, PublicPaginationDto, PublicPoliciesResponseDto,
        PublicPriceRangeDto, PublicProductCardDto, PublicProductDetailDto, PublicReviewDto,
        PublicSeoDto, PublicSocialLinkDto, PublicStoreConfigDto, PublicSwatchDto,
        PublicVariantDto, StorefrontHomeResponseDto, StorefrontProductsQueryDto,
        StorefrontProductsResponseDto,
    },
    entities::{
        banners, enquiries, fabric_types, notifications,
        prelude::{
            Banners, FabricTypes, ProductCategories, ProductMedia, ProductVariants, Products,
            Reviews, SeoMetadata, SiteSettings, Users,
        },
        product_categories, product_media, product_variants, products, reviews, seo_metadata,
        site_settings,
    },
    handlers::{middleware::SESSION_USER_ID_KEY, users::AppState},
    utils::db_errors::{bad_request, map_db_error, not_found, ApiErrorResponse},
};

pub(crate) fn decimal_to_f64(value: Decimal) -> f64 {
    value.to_string().parse::<f64>().unwrap_or(0.0)
}

pub(crate) fn format_inr(amount: f64, with_decimals: bool) -> String {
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

fn format_compact_num(val: f64) -> String {
    if (val - val.round()).abs() < 1e-6 {
        format!("{}", val.round() as i64)
    } else {
        format!("{val:.2}")
            .trim_end_matches('0')
            .trim_end_matches('.')
            .to_string()
    }
}

pub(crate) fn format_dimensions(
    lv: Option<Decimal>,
    lu: Option<&str>,
    wv: Option<Decimal>,
    wu: Option<&str>,
) -> Option<String> {
    let l = lv.map(|d| format!("{}{}", format_compact_num(decimal_to_f64(d)), lu.unwrap_or("m")));
    let w = wv.map(|d| format!("{}{}", format_compact_num(decimal_to_f64(d)), wu.unwrap_or("in")));
    match (l, w) {
        (Some(ls), Some(ws)) => Some(format!("{ls} × {ws}")),
        (Some(ls), None) => Some(ls),
        (None, Some(ws)) => Some(format!("{ws} width")),
        (None, None) => None,
    }
}

fn is_valid_email(raw: &str) -> bool {
    let s = raw.trim();
    if s.len() < 5 || s.len() > 254 || s.contains(' ') {
        return false;
    }
    match s.split_once('@') {
        Some((local, domain)) => !local.is_empty() && domain.contains('.') && !domain.ends_with('.'),
        None => false,
    }
}

async fn load_public_config(db: &sea_orm::DatabaseConnection) -> PublicStoreConfigDto {
    let row = SiteSettings::find()
        .order_by_asc(site_settings::Column::Id)
        .one(db)
        .await
        .ok()
        .flatten();

    match row {
        Some(s) => {
            let social_links = s
                .social_links
                .as_ref()
                .and_then(|v| serde_json::from_value::<Vec<PublicSocialLinkDto>>(v.clone()).ok())
                .unwrap_or_default();
            PublicStoreConfigDto {
                site_name: s.site_name,
                store_tagline: s.store_tagline,
                logo_url: s.logo_url,
                favicon_url: s.favicon_url,
                support_email: s.support_email,
                support_phone: s.support_phone,
                under_maintenance: s.under_maintenance,
                maintenance_message: s.maintenance_message,
                social_links,
            }
        }
        None => PublicStoreConfigDto {
            site_name: "Lunara Fashion".to_string(),
            store_tagline: Some("Woven Elegance, Cut For You".to_string()),
            logo_url: Some("/uploads/lunara_logo.jpg".to_string()),
            favicon_url: None,
            support_email: Some("support@lunarafashion.in".to_string()),
            support_phone: None,
            under_maintenance: false,
            maintenance_message: None,
            social_links: vec![],
        },
    }
}

/// GET /api/storefront/home — Single aggregated payload for the Lunara Fashion Home Page
pub async fn get_home_data(
    State(state): State<AppState>,
) -> Result<Json<StorefrontHomeResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let now = Utc::now();
    let config = load_public_config(&state.db).await;

    // 1. Live Banners (respecting is_active AND scheduled start_date / end_date window)
    let raw_banners = Banners::find()
        .filter(banners::Column::IsActive.eq(true))
        .order_by_asc(banners::Column::DisplayOrder)
        .order_by_desc(banners::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading storefront banners", false))?;

    let banners: Vec<PublicBannerDto> = raw_banners
        .into_iter()
        .filter(|b| {
            if b.display_type.eq_ignore_ascii_case("scheduled") {
                if let Some(start) = b.start_date {
                    if now < start.with_timezone(&Utc) {
                        return false;
                    }
                }
                if let Some(end) = b.end_date {
                    if now > end.with_timezone(&Utc) {
                        return false;
                    }
                }
            }
            true
        })
        .map(|b| PublicBannerDto {
            id: b.id,
            title: b.title,
            subtitle: b.subtitle,
            image_video: b.image_video,
            media_type: b.media_type,
            thumbnail_url: b.thumbnail_url,
            mobile_image_video: b.mobile_image_video,
            mobile_media_type: b.mobile_media_type,
            mobile_thumbnail_url: b.mobile_thumbnail_url,
            redirect_url: b.redirect_url,
            cta_label: b.cta_label,
            display_order: b.display_order,
        })
        .collect();

    // 2. Active Products, Categories, Fabric Types, Variants, Approved Reviews
    let raw_categories = ProductCategories::find()
        .filter(product_categories::Column::IsActive.eq(true))
        .order_by_desc(product_categories::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading storefront categories", false))?;

    let raw_products = Products::find()
        .filter(products::Column::IsActive.eq(true))
        .order_by_desc(products::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading storefront products", false))?;

    let raw_variants = ProductVariants::find()
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading product variants", false))?;

    let raw_fabrics = FabricTypes::find()
        .filter(fabric_types::Column::IsActive.eq(true))
        .order_by_asc(fabric_types::Column::Name)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading fabric types", false))?;

    let raw_reviews = Reviews::find()
        .filter(reviews::Column::IsApproved.eq(true))
        .order_by_desc(reviews::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading approved reviews", false))?;

    let mut cat_lookup: HashMap<Uuid, (String, String)> = HashMap::new();
    let mut cat_counts: HashMap<Uuid, usize> = HashMap::new();
    let mut fabric_counts: HashMap<String, usize> = HashMap::new();
    let mut product_lookup: HashMap<Uuid, (String, String)> = HashMap::new();

    for c in &raw_categories {
        cat_lookup.insert(
            c.id,
            (
                c.title.clone().unwrap_or_else(|| c.slug.clone()),
                c.slug.clone(),
            ),
        );
    }

    for p in &raw_products {
        product_lookup.insert(p.id, (p.pd_name.clone(), p.slug.clone()));
        if let Some(cid) = p.category_id {
            *cat_counts.entry(cid).or_default() += 1;
        }
        if let Some(ref f) = p.fabric_type {
            *fabric_counts.entry(f.trim().to_ascii_lowercase()).or_default() += 1;
        }
    }

    let mut variant_map: HashMap<Uuid, Vec<product_variants::Model>> = HashMap::new();
    for v in raw_variants {
        variant_map.entry(v.product_id).or_default().push(v);
    }

    let mut rating_sum: HashMap<Uuid, (i64, usize)> = HashMap::new();
    for r in &raw_reviews {
        let entry = rating_sum.entry(r.product_id).or_insert((0, 0));
        entry.0 += r.rating as i64;
        entry.1 += 1;
    }

    let categories: Vec<PublicCategoryDto> = raw_categories
        .into_iter()
        .map(|c| {
            let count = cat_counts.get(&c.id).copied().unwrap_or(0);
            PublicCategoryDto {
                id: c.id,
                title: c.title.unwrap_or_else(|| c.slug.clone()),
                subtitle: c.subtitle,
                slug: c.slug,
                image_video: c.image_video,
                product_count: count,
            }
        })
        .collect();

    let fabric_types: Vec<PublicFabricTypeDto> = raw_fabrics
        .into_iter()
        .map(|f| {
            let count = fabric_counts
                .get(&f.name.trim().to_ascii_lowercase())
                .copied()
                .unwrap_or(0);
            PublicFabricTypeDto {
                id: f.id,
                name: f.name,
                sku_prefix: f.sku_prefix,
                gsm_care_note: f.gsm_care_note,
                product_count: count,
            }
        })
        .collect();

    let featured_products: Vec<PublicProductCardDto> = raw_products
        .into_iter()
        .take(24)
        .map(|p| {
            let mrp = decimal_to_f64(p.mrp);
            let sale_price = decimal_to_f64(p.sale_price);
            let discount_percent = if mrp > sale_price && mrp > 0.0 {
                (((mrp - sale_price) / mrp) * 100.0).round() as i32
            } else {
                0
            };
            let (category_title, category_slug) = p
                .category_id
                .and_then(|cid| cat_lookup.get(&cid).cloned())
                .map(|(t, s)| (Some(t), Some(s)))
                .unwrap_or((None, None));

            let vars = variant_map.remove(&p.id).unwrap_or_default();
            let variant_count = vars.len();
            let total_stock: i32 = vars.iter().map(|v| v.stock_quantity.max(0)).sum();
            let in_stock = variant_count == 0 || total_stock > 0;

            let mut swatches = Vec::new();
            for v in &vars {
                if let Some(ref hex) = v.color_hex {
                    let h = hex.trim();
                    if !h.is_empty() && !swatches.iter().any(|s: &PublicSwatchDto| s.color_hex.eq_ignore_ascii_case(h)) {
                        swatches.push(PublicSwatchDto {
                            color_name: v.color_name.clone(),
                            color_hex: h.to_string(),
                        });
                        if swatches.len() >= 5 {
                            break;
                        }
                    }
                }
            }

            let (avg_rating, review_count) = rating_sum
                .get(&p.id)
                .map(|(sum, cnt)| (Some((*sum as f64) / (*cnt as f64)), *cnt))
                .unwrap_or((None, 0));

            PublicProductCardDto {
                id: p.id,
                name: p.pd_name,
                slug: p.slug,
                image_url: p.pd_image,
                fabric_type: p.fabric_type,
                category_title,
                category_slug,
                mrp,
                sale_price,
                mrp_display: format_inr(mrp, false),
                sale_price_display: format_inr(sale_price, true),
                discount_percent,
                dimensions_label: format_dimensions(
                    p.default_length_value,
                    p.default_length_unit.as_deref(),
                    p.default_width_value,
                    p.default_width_unit.as_deref(),
                ),
                variant_count,
                in_stock,
                total_stock,
                swatches,
                avg_rating,
                review_count,
            }
        })
        .collect();

    // 3. Approved customer reviews (top 6 with comments)
    let reviews_slice: Vec<reviews::Model> = raw_reviews
        .into_iter()
        .filter(|r| r.comment.as_deref().is_some_and(|c| !c.trim().is_empty()))
        .take(6)
        .collect();

    let reviews: Vec<PublicReviewDto> = if reviews_slice.is_empty() {
        vec![]
    } else {
        let user_rows = Users::find()
            .all(&state.db)
            .await
            .unwrap_or_default();
        let user_map: HashMap<Uuid, String> = user_rows
            .into_iter()
            .map(|u| (u.id, u.username))
            .collect();

        reviews_slice
            .into_iter()
            .map(|r| {
                let (product_name, product_slug) = product_lookup
                    .get(&r.product_id)
                    .cloned()
                    .unwrap_or_else(|| ("Lunara Weave".to_string(), String::new()));
                let customer_name = user_map
                    .get(&r.user_id)
                    .cloned()
                    .unwrap_or_else(|| "Verified Member".to_string());
                PublicReviewDto {
                    id: r.id,
                    product_name,
                    product_slug,
                    customer_name,
                    rating: r.rating,
                    comment: r.comment.unwrap_or_default(),
                    is_verified_purchase: r.is_verified_purchase,
                    created_at: r.created_at.to_rfc3339(),
                }
            })
            .collect()
    };

    // 4. Optional SEO metadata for "/"
    let seo = SeoMetadata::find()
        .filter(seo_metadata::Column::PagePath.eq("/"))
        .one(&state.db)
        .await
        .ok()
        .flatten()
        .map(|s| PublicSeoDto {
            meta_title: s.meta_title,
            meta_description: s.meta_description,
            og_image_url: s.og_image_url,
        });

    Ok(Json(StorefrontHomeResponseDto {
        config,
        banners,
        categories,
        fabric_types,
        featured_products,
        reviews,
        seo,
    }))
}

/// POST /api/storefront/enquiries — Public bulk / wedding / product enquiry form
pub async fn create_public_enquiry(
    session: Session,
    State(state): State<AppState>,
    Json(payload): Json<CreatePublicEnquiryDto>,
) -> Result<(StatusCode, Json<PublicEnquiryResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let name = payload.name.trim().to_string();
    let email = payload.email.trim().to_ascii_lowercase();
    let subject = payload.subject.trim().to_string();
    let message = payload.message.trim().to_string();
    let phone = payload
        .phone
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    if name.len() < 2 {
        return Err(bad_request("Please enter your name.", Some("name")));
    }
    if !is_valid_email(&email) {
        return Err(bad_request("Please enter a valid email address.", Some("email")));
    }
    if subject.len() < 3 {
        return Err(bad_request("Please add a brief subject.", Some("subject")));
    }
    if message.len() < 10 {
        return Err(bad_request(
            "Please share a few details in your message (at least 10 characters).",
            Some("message"),
        ));
    }

    let enquiry_type = payload
        .enquiry_type
        .as_deref()
        .unwrap_or("BULK")
        .trim()
        .to_ascii_uppercase();
    let normalized_type = match enquiry_type.as_str() {
        "GENERAL" | "BULK" | "PRODUCT" => enquiry_type,
        _ => "GENERAL".to_string(),
    };

    let session_user_id: Option<Uuid> = session.get(SESSION_USER_ID_KEY).await.unwrap_or(None);
    let now = Utc::now().into();
    let new_id = Uuid::new_v4();

    let model = enquiries::ActiveModel {
        id: Set(new_id),
        user_id: Set(session_user_id),
        product_id: Set(payload.product_id),
        enquiry_type: Set(normalized_type.clone()),
        name: Set(name.clone()),
        email: Set(email),
        phone: Set(phone),
        subject: Set(subject.clone()),
        message: Set(message),
        status: Set("OPEN".to_string()),
        admin_reply: Set(None),
        replied_by: Set(None),
        replied_at: Set(None),
        created_at: Set(now),
        updated_at: Set(now),
    };

    model
        .insert(&state.db)
        .await
        .map_err(|e| map_db_error(e, "submitting enquiry", false))?;

    // Surface immediately inside the Admin Panel notification bell
    let notif = notifications::ActiveModel {
        id: Set(Uuid::new_v4()),
        user_id: Set(None),
        admin_id: Set(None),
        notification_type: Set("ENQUIRY_RECEIVED".to_string()),
        title: Set(format!("New {normalized_type} enquiry")),
        message: Set(Some(format!("{name}: {subject}"))),
        reference_id: Set(Some(new_id)),
        is_read: Set(false),
        read_at: Set(None),
        created_at: Set(now),
    };
    let _ = notif.insert(&state.db).await;

    Ok((
        StatusCode::CREATED,
        Json(PublicEnquiryResponseDto {
            success: true,
            message: "Thank you! Our bridal & boutique styling desk will reply within 24 hours.".to_string(),
            id: new_id,
        }),
    ))
}

pub(crate) fn build_product_card(
    p: products::Model,
    cat_lookup: &HashMap<Uuid, (String, String)>,
    vars: &[product_variants::Model],
    rating_sum: &HashMap<Uuid, (i64, usize)>,
) -> PublicProductCardDto {
    let mrp = decimal_to_f64(p.mrp);
    let sale_price = decimal_to_f64(p.sale_price);
    let discount_percent = if mrp > sale_price && mrp > 0.0 {
        (((mrp - sale_price) / mrp) * 100.0).round() as i32
    } else {
        0
    };
    let (category_title, category_slug) = p
        .category_id
        .and_then(|cid| cat_lookup.get(&cid).cloned())
        .map(|(t, s)| (Some(t), Some(s)))
        .unwrap_or((None, None));

    let variant_count = vars.len();
    let total_stock: i32 = vars.iter().map(|v| v.stock_quantity.max(0)).sum();
    let in_stock = variant_count == 0 || total_stock > 0;

    let mut swatches = Vec::new();
    for v in vars {
        if let Some(ref hex) = v.color_hex {
            let h = hex.trim();
            if !h.is_empty()
                && !swatches
                    .iter()
                    .any(|s: &PublicSwatchDto| s.color_hex.eq_ignore_ascii_case(h))
            {
                swatches.push(PublicSwatchDto {
                    color_name: v.color_name.clone(),
                    color_hex: h.to_string(),
                });
                if swatches.len() >= 5 {
                    break;
                }
            }
        }
    }

    let (avg_rating, review_count) = rating_sum
        .get(&p.id)
        .map(|(sum, cnt)| (Some((*sum as f64) / (*cnt as f64)), *cnt))
        .unwrap_or((None, 0));

    PublicProductCardDto {
        id: p.id,
        name: p.pd_name,
        slug: p.slug,
        image_url: p.pd_image,
        fabric_type: p.fabric_type,
        category_title,
        category_slug,
        mrp,
        sale_price,
        mrp_display: format_inr(mrp, false),
        sale_price_display: format_inr(sale_price, true),
        discount_percent,
        dimensions_label: format_dimensions(
            p.default_length_value,
            p.default_length_unit.as_deref(),
            p.default_width_value,
            p.default_width_unit.as_deref(),
        ),
        variant_count,
        in_stock,
        total_stock,
        swatches,
        avg_rating,
        review_count,
    }
}

/// GET /api/storefront/products — Collection Catalog with filtering, search, sorting & pagination
pub async fn list_public_products(
    State(state): State<AppState>,
    Query(query): Query<StorefrontProductsQueryDto>,
) -> Result<Json<StorefrontProductsResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let raw_categories = ProductCategories::find()
        .filter(product_categories::Column::IsActive.eq(true))
        .order_by_asc(product_categories::Column::Title)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading categories", false))?;

    let raw_products = Products::find()
        .filter(products::Column::IsActive.eq(true))
        .order_by_desc(products::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading products", false))?;

    let raw_variants = ProductVariants::find()
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading product variants", false))?;

    let raw_fabrics = FabricTypes::find()
        .filter(fabric_types::Column::IsActive.eq(true))
        .order_by_asc(fabric_types::Column::Name)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading fabric types", false))?;

    let raw_reviews = Reviews::find()
        .filter(reviews::Column::IsApproved.eq(true))
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading approved reviews", false))?;

    let mut cat_lookup: HashMap<Uuid, (String, String)> = HashMap::new();
    let mut cat_counts: HashMap<Uuid, usize> = HashMap::new();
    let mut fabric_counts: HashMap<String, usize> = HashMap::new();
    let mut price_min = f64::INFINITY;
    let mut price_max = 0.0_f64;

    for c in &raw_categories {
        cat_lookup.insert(
            c.id,
            (
                c.title.clone().unwrap_or_else(|| c.slug.clone()),
                c.slug.clone(),
            ),
        );
    }
    for p in &raw_products {
        let sp = decimal_to_f64(p.sale_price);
        if sp < price_min {
            price_min = sp;
        }
        if sp > price_max {
            price_max = sp;
        }
        if let Some(cid) = p.category_id {
            *cat_counts.entry(cid).or_default() += 1;
        }
        if let Some(ref f) = p.fabric_type {
            *fabric_counts.entry(f.trim().to_ascii_lowercase()).or_default() += 1;
        }
    }

    let mut variant_map: HashMap<Uuid, Vec<product_variants::Model>> = HashMap::new();
    for v in raw_variants {
        variant_map.entry(v.product_id).or_default().push(v);
    }

    let mut rating_sum: HashMap<Uuid, (i64, usize)> = HashMap::new();
    for r in &raw_reviews {
        let entry = rating_sum.entry(r.product_id).or_insert((0, 0));
        entry.0 += r.rating as i64;
        entry.1 += 1;
    }

    let mut cards: Vec<PublicProductCardDto> = raw_products
        .into_iter()
        .map(|p| {
            let pid = p.id;
            let vars = variant_map.remove(&pid).unwrap_or_default();
            build_product_card(p, &cat_lookup, &vars, &rating_sum)
        })
        .collect();

    // Apply filters
    let search_q = query
        .q
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty());
    let category_filter = query
        .category
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");
    let fabric_filter = query
        .fabric
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");

    cards.retain(|p| {
        if let Some(ref q) = search_q {
            let hay_match = p.name.to_ascii_lowercase().contains(q)
                || p.slug.to_ascii_lowercase().contains(q)
                || p.fabric_type
                    .as_deref()
                    .is_some_and(|f| f.to_ascii_lowercase().contains(q))
                || p.category_title
                    .as_deref()
                    .is_some_and(|c| c.to_ascii_lowercase().contains(q))
                || p.swatches.iter().any(|s| {
                    s.color_name
                        .as_deref()
                        .is_some_and(|n| n.to_ascii_lowercase().contains(q))
                });
            if !hay_match {
                return false;
            }
        }
        if let Some(ref cf) = category_filter {
            if p.category_slug.as_deref().map(str::to_ascii_lowercase).as_deref() != Some(cf.as_str()) {
                return false;
            }
        }
        if let Some(ref ff) = fabric_filter {
            let ok = p
                .fabric_type
                .as_deref()
                .is_some_and(|f| f.to_ascii_lowercase().contains(ff));
            if !ok {
                return false;
            }
        }
        if let Some(min_p) = query.min_price {
            if p.sale_price < min_p {
                return false;
            }
        }
        if let Some(max_p) = query.max_price {
            if p.sale_price > max_p {
                return false;
            }
        }
        if query.in_stock.unwrap_or(false) && !p.in_stock {
            return false;
        }
        true
    });

    // Sort
    match query
        .sort
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .as_deref()
        .unwrap_or("newest")
    {
        "price_asc" => cards.sort_by(|a, b| a.sale_price.total_cmp(&b.sale_price)),
        "price_desc" => cards.sort_by(|a, b| b.sale_price.total_cmp(&a.sale_price)),
        "discount" => cards.sort_by(|a, b| b.discount_percent.cmp(&a.discount_percent)),
        "rating" => cards.sort_by(|a, b| {
            b.avg_rating
                .unwrap_or(0.0)
                .total_cmp(&a.avg_rating.unwrap_or(0.0))
        }),
        _ => {}
    }

    let limit = query.limit.unwrap_or(12).clamp(1, 48);
    let total = cards.len() as u64;
    let total_pages = if total == 0 {
        1
    } else {
        total.div_ceil(limit)
    };
    let page = query.page.unwrap_or(1).clamp(1, total_pages);
    let offset = ((page - 1) * limit) as usize;
    let items: Vec<PublicProductCardDto> = cards
        .into_iter()
        .skip(offset)
        .take(limit as usize)
        .collect();

    let categories: Vec<PublicCategoryDto> = raw_categories
        .into_iter()
        .map(|c| {
            let count = cat_counts.get(&c.id).copied().unwrap_or(0);
            PublicCategoryDto {
                id: c.id,
                title: c.title.unwrap_or_else(|| c.slug.clone()),
                subtitle: c.subtitle,
                slug: c.slug,
                image_video: c.image_video,
                product_count: count,
            }
        })
        .collect();

    let fabric_types: Vec<PublicFabricTypeDto> = raw_fabrics
        .into_iter()
        .map(|f| {
            let count = fabric_counts
                .get(&f.name.trim().to_ascii_lowercase())
                .copied()
                .unwrap_or(0);
            PublicFabricTypeDto {
                id: f.id,
                name: f.name,
                sku_prefix: f.sku_prefix,
                gsm_care_note: f.gsm_care_note,
                product_count: count,
            }
        })
        .collect();

    Ok(Json(StorefrontProductsResponseDto {
        items,
        categories,
        fabric_types,
        price_range: PublicPriceRangeDto {
            min: if price_min.is_finite() { price_min } else { 0.0 },
            max: price_max,
        },
        pagination: PublicPaginationDto {
            page,
            limit,
            total,
            total_pages,
        },
    }))
}

/// GET /api/storefront/products/{slug} — Complete Product Detail payload
pub async fn get_product_detail(
    Path(slug): Path<String>,
    State(state): State<AppState>,
) -> Result<Json<PublicProductDetailDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let clean_slug = slug.trim().to_ascii_lowercase();
    let product = Products::find()
        .filter(products::Column::Slug.eq(&clean_slug))
        .filter(products::Column::IsActive.eq(true))
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading product detail", false))?
        .ok_or_else(|| not_found("We could not find that fabric or garment."))?;

    let category = match product.category_id {
        Some(cid) => ProductCategories::find_by_id(cid)
            .one(&state.db)
            .await
            .ok()
            .flatten(),
        None => None,
    };

    let fabric_care_note = match product.fabric_type.as_deref() {
        Some(fname) => {
            let upper = fname.trim().to_ascii_uppercase();
            FabricTypes::find()
                .filter(fabric_types::Column::Name.eq(upper))
                .one(&state.db)
                .await
                .ok()
                .flatten()
                .and_then(|f| f.gsm_care_note)
        }
        None => None,
    };

    let media_rows = ProductMedia::find()
        .filter(product_media::Column::ProductId.eq(product.id))
        .order_by_asc(product_media::Column::DisplayOrder)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading product gallery", false))?;

    let variant_rows = ProductVariants::find()
        .filter(product_variants::Column::ProductId.eq(product.id))
        .order_by_asc(product_variants::Column::ColorName)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading product variants", false))?;

    let review_rows = Reviews::find()
        .filter(reviews::Column::ProductId.eq(product.id))
        .filter(reviews::Column::IsApproved.eq(true))
        .order_by_desc(reviews::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading product reviews", false))?;

    let mrp = decimal_to_f64(product.mrp);
    let sale_price = decimal_to_f64(product.sale_price);
    let discount_percent = if mrp > sale_price && mrp > 0.0 {
        (((mrp - sale_price) / mrp) * 100.0).round() as i32
    } else {
        0
    };

    let total_stock: i32 = variant_rows.iter().map(|v| v.stock_quantity.max(0)).sum();
    let in_stock = variant_rows.is_empty() || total_stock > 0;

    let variants: Vec<PublicVariantDto> = variant_rows
        .into_iter()
        .map(|v| {
            let eff_price = v.price_override.map(decimal_to_f64).unwrap_or(sale_price);
            PublicVariantDto {
                id: v.id,
                color_name: v.color_name,
                color_hex: v.color_hex,
                cut_length_label: v.cut_length_label,
                sku: v.sku,
                price: eff_price,
                price_display: format_inr(eff_price, true),
                stock_quantity: v.stock_quantity.max(0),
                dimensions_label: format_dimensions(
                    v.length_value.or(product.default_length_value),
                    v.length_unit.as_deref().or(product.default_length_unit.as_deref()),
                    v.width_value.or(product.default_width_value),
                    v.width_unit.as_deref().or(product.default_width_unit.as_deref()),
                ),
            }
        })
        .collect();

    let media: Vec<PublicMediaItemDto> = media_rows
        .into_iter()
        .map(|m| PublicMediaItemDto {
            id: m.id,
            media_type: m.media_type,
            url: m.url,
            thumbnail_url: m.thumbnail_url,
            display_order: m.display_order,
        })
        .collect();

    let (avg_rating, review_count) = if review_rows.is_empty() {
        (None, 0)
    } else {
        let sum: i64 = review_rows.iter().map(|r| r.rating as i64).sum();
        (Some((sum as f64) / (review_rows.len() as f64)), review_rows.len())
    };

    let reviews: Vec<PublicReviewDto> = if review_rows.is_empty() {
        vec![]
    } else {
        let users = Users::find().all(&state.db).await.unwrap_or_default();
        let user_map: HashMap<Uuid, String> = users.into_iter().map(|u| (u.id, u.username)).collect();
        review_rows
            .into_iter()
            .map(|r| PublicReviewDto {
                id: r.id,
                product_name: product.pd_name.clone(),
                product_slug: product.slug.clone(),
                customer_name: user_map
                    .get(&r.user_id)
                    .cloned()
                    .unwrap_or_else(|| "Verified Member".to_string()),
                rating: r.rating,
                comment: r.comment.unwrap_or_default(),
                is_verified_purchase: r.is_verified_purchase,
                created_at: r.created_at.to_rfc3339(),
            })
            .collect()
    };

    // Related products (same category or fabric, excluding self, max 4)
    let all_products = Products::find()
        .filter(products::Column::IsActive.eq(true))
        .filter(products::Column::Id.ne(product.id))
        .order_by_desc(products::Column::CreatedAt)
        .all(&state.db)
        .await
        .unwrap_or_default();

    let all_cats = ProductCategories::find()
        .filter(product_categories::Column::IsActive.eq(true))
        .all(&state.db)
        .await
        .unwrap_or_default();
    let cat_lookup: HashMap<Uuid, (String, String)> = all_cats
        .into_iter()
        .map(|c| (c.id, (c.title.unwrap_or_else(|| c.slug.clone()), c.slug)))
        .collect();

    let all_vars = ProductVariants::find().all(&state.db).await.unwrap_or_default();
    let mut var_map: HashMap<Uuid, Vec<product_variants::Model>> = HashMap::new();
    for v in all_vars {
        var_map.entry(v.product_id).or_default().push(v);
    }

    let empty_ratings = HashMap::new();
    let mut related_same = Vec::new();
    let mut related_other = Vec::new();
    for rp in all_products {
        let same_cat = rp.category_id.is_some() && rp.category_id == product.category_id;
        let same_fab = rp.fabric_type.is_some() && rp.fabric_type == product.fabric_type;
        let rid = rp.id;
        let card = build_product_card(
            rp,
            &cat_lookup,
            &var_map.remove(&rid).unwrap_or_default(),
            &empty_ratings,
        );
        if same_cat || same_fab {
            related_same.push(card);
        } else {
            related_other.push(card);
        }
    }
    related_same.extend(related_other);
    let related_products: Vec<PublicProductCardDto> = related_same.into_iter().take(4).collect();

    let seo = SeoMetadata::find()
        .filter(seo_metadata::Column::PagePath.eq(format!("/products/{}", product.slug)))
        .one(&state.db)
        .await
        .ok()
        .flatten()
        .map(|s| PublicSeoDto {
            meta_title: s.meta_title,
            meta_description: s.meta_description,
            og_image_url: s.og_image_url,
        });

    Ok(Json(PublicProductDetailDto {
        id: product.id,
        name: product.pd_name,
        slug: product.slug,
        image_url: product.pd_image,
        description: product.product_detail,
        fabric_type: product.fabric_type,
        fabric_care_note,
        category_id: category.as_ref().map(|c| c.id),
        category_title: category
            .as_ref()
            .map(|c| c.title.clone().unwrap_or_else(|| c.slug.clone())),
        category_slug: category.as_ref().map(|c| c.slug.clone()),
        mrp,
        sale_price,
        mrp_display: format_inr(mrp, false),
        sale_price_display: format_inr(sale_price, true),
        discount_percent,
        dimensions_label: format_dimensions(
            product.default_length_value,
            product.default_length_unit.as_deref(),
            product.default_width_value,
            product.default_width_unit.as_deref(),
        ),
        in_stock,
        total_stock,
        media,
        variants,
        avg_rating,
        review_count,
        reviews,
        related_products,
        seo,
    }))
}

/// GET /api/storefront/policies — Support, Privacy Policy, Terms & Return/Refund Policy from site_settings
pub async fn get_public_policies(
    State(state): State<AppState>,
) -> Result<Json<PublicPoliciesResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let row = SiteSettings::find()
        .order_by_asc(site_settings::Column::Id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading store policies", false))?;

    let config = load_public_config(&state.db).await;
    let seo = SeoMetadata::find()
        .filter(seo_metadata::Column::PagePath.eq("/support"))
        .one(&state.db)
        .await
        .ok()
        .flatten()
        .map(|s| PublicSeoDto {
            meta_title: s.meta_title,
            meta_description: s.meta_description,
            og_image_url: s.og_image_url,
        });

    Ok(Json(PublicPoliciesResponseDto {
        config,
        privacy_policy: row.as_ref().and_then(|r| r.privacy_policy.clone()),
        terms_condition: row.as_ref().and_then(|r| r.terms_condition.clone()),
        return_refund_policy: row.as_ref().and_then(|r| r.return_refund_policy.clone()),
        updated_at: row.map(|r| r.updated_at.to_rfc3339()),
        seo,
    }))
}
