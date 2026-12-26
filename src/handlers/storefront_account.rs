use axum::{
    extract::{FromRequest, Multipart, Path, Request, State},
    http::{header, StatusCode},
    Json,
};
use chrono::Utc;
use sea_orm::{
    prelude::Decimal, ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter,
    QueryOrder, QuerySelect, Set, TransactionTrait,
};
use std::collections::HashMap;
use std::str::FromStr;
use tower_sessions::Session;
use uuid::Uuid;

use crate::{
    dtos::storefront::{
        AddCartItemDto, CartItemDto, CartResponseDto, CheckoutResponseDto,
        CreateCustomerReviewDto, CustomerAddressDto, CustomerEnquiryDto, PublicOrderDto,
        PublicOrderItemDto, PublicPaymentSummaryDto, UpdateCartItemDto, UpsertCustomerAddressDto,
        WishlistResponseDto, WishlistToggleDto,
    },
    entities::{
        cart_items, carts, enquiries, notifications, order_items, orders, payments,
        prelude::{
            CartItems, Carts, Enquiries, OrderItems, Orders, Payments, ProductCategories,
            ProductVariants, Products, UserAddresses, WishlistItems, Wishlists,
        },
        product_variants, products, reviews, user_addresses, wishlist_items,
        wishlists,
    },
    handlers::{
        middleware::SESSION_USER_ID_KEY,
        storefront::{build_product_card, decimal_to_f64, format_inr},
        users::AppState,
    },
    utils::db_errors::{bad_request, conflict, map_db_error, not_found, ApiErrorResponse},
};

const FREE_SHIPPING_THRESHOLD: f64 = 2999.0;
const FLAT_SHIPPING_FEE: f64 = 99.0;
const MAX_PROOF_BYTES: usize = 8 * 1024 * 1024;

fn parse_decimal(val: f64, field: &str) -> Result<Decimal, (StatusCode, Json<ApiErrorResponse>)> {
    Decimal::from_str(&format!("{val:.2}"))
        .map_err(|_| bad_request(format!("Invalid numeric value for {field}."), Some(field)))
}

async fn current_user_id(
    session: &Session,
) -> Result<Uuid, (StatusCode, Json<ApiErrorResponse>)> {
    session
        .get::<Uuid>(SESSION_USER_ID_KEY)
        .await
        .ok()
        .flatten()
        .ok_or_else(|| {
            (
                StatusCode::UNAUTHORIZED,
                Json(ApiErrorResponse {
                    success: false,
                    code: "UNAUTHORIZED",
                    message: "Please sign in to continue.".to_string(),
                    field: None,
                    can_archive: None,
                }),
            )
        })
}

fn compute_shipping(subtotal: f64) -> f64 {
    if subtotal <= 0.0 || subtotal >= FREE_SHIPPING_THRESHOLD {
        0.0
    } else {
        FLAT_SHIPPING_FEE
    }
}

fn build_tracking_url(courier: Option<&str>, tracking_number: Option<&str>, existing: Option<String>) -> Option<String> {
    if let Some(url) = existing.filter(|u| !u.trim().is_empty()) {
        return Some(url);
    }
    let tn = tracking_number?.trim();
    if tn.is_empty() {
        return None;
    }
    let c = courier.unwrap_or("").to_ascii_lowercase();
    if c.contains("india post") || c.contains("speed post") {
        Some(format!(
            "https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx?consignment={tn}"
        ))
    } else if c.contains("delhivery") {
        Some(format!("https://www.delhivery.com/track/package/{tn}"))
    } else if c.contains("dtdc") {
        Some(format!("https://www.dtdc.in/tracking.asp?strCnno={tn}"))
    } else if c.contains("bluedart") || c.contains("blue dart") {
        Some(format!("https://www.bluedart.com/tracking?trackFor=0&trackNo={tn}"))
    } else {
        None
    }
}

async fn ensure_user_cart(
    db: &DatabaseConnection,
    user_id: Uuid,
) -> Result<carts::Model, (StatusCode, Json<ApiErrorResponse>)> {
    if let Some(existing) = Carts::find()
        .filter(carts::Column::UserId.eq(user_id))
        .one(db)
        .await
        .map_err(|e| map_db_error(e, "cart lookup", false))?
    {
        return Ok(existing);
    }
    let now = Utc::now().into();
    let created = carts::ActiveModel {
        id: Set(Uuid::new_v4()),
        user_id: Set(user_id),
        created_at: Set(now),
        updated_at: Set(now),
    }
    .insert(db)
    .await;
    match created {
        Ok(c) => Ok(c),
        Err(err) => {
            // Concurrent create race: re-fetch
            if let Some(existing) = Carts::find()
                .filter(carts::Column::UserId.eq(user_id))
                .one(db)
                .await
                .ok()
                .flatten()
            {
                Ok(existing)
            } else {
                Err(map_db_error(err, "cart creation", false))
            }
        }
    }
}

async fn build_cart_response(
    db: &DatabaseConnection,
    user_id: Uuid,
) -> Result<CartResponseDto, (StatusCode, Json<ApiErrorResponse>)> {
    let maybe_cart = Carts::find()
        .filter(carts::Column::UserId.eq(user_id))
        .one(db)
        .await
        .map_err(|e| map_db_error(e, "cart lookup", false))?;

    let Some(cart) = maybe_cart else {
        return Ok(CartResponseDto {
            items: vec![],
            item_count: 0,
            subtotal: 0.0,
            subtotal_display: format_inr(0.0, true),
            shipping_fee: 0.0,
            shipping_fee_display: format_inr(0.0, true),
            free_shipping_threshold: FREE_SHIPPING_THRESHOLD,
            total_amount: 0.0,
            total_amount_display: format_inr(0.0, true),
        });
    };

    let rows = CartItems::find()
        .filter(cart_items::Column::CartId.eq(cart.id))
        .order_by_desc(cart_items::Column::CreatedAt)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "loading cart items", false))?;

    if rows.is_empty() {
        return Ok(CartResponseDto {
            items: vec![],
            item_count: 0,
            subtotal: 0.0,
            subtotal_display: format_inr(0.0, true),
            shipping_fee: 0.0,
            shipping_fee_display: format_inr(0.0, true),
            free_shipping_threshold: FREE_SHIPPING_THRESHOLD,
            total_amount: 0.0,
            total_amount_display: format_inr(0.0, true),
        });
    }

    let prod_ids: Vec<Uuid> = rows.iter().map(|r| r.product_id).collect();
    let var_ids: Vec<Uuid> = rows.iter().filter_map(|r| r.variant_id).collect();

    let prod_map: HashMap<Uuid, products::Model> = Products::find()
        .filter(products::Column::Id.is_in(prod_ids))
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "loading cart products", false))?
        .into_iter()
        .map(|p| (p.id, p))
        .collect();

    let var_map: HashMap<Uuid, product_variants::Model> = if var_ids.is_empty() {
        HashMap::new()
    } else {
        ProductVariants::find()
            .filter(product_variants::Column::Id.is_in(var_ids))
            .all(db)
            .await
            .map_err(|e| map_db_error(e, "loading cart variants", false))?
            .into_iter()
            .map(|v| (v.id, v))
            .collect()
    };

    let mut items = Vec::new();
    let mut item_count = 0i32;
    let mut subtotal = 0.0_f64;

    for row in rows {
        let Some(p) = prod_map.get(&row.product_id) else {
            continue;
        };
        let variant = row.variant_id.and_then(|vid| var_map.get(&vid));
        let unit_price = variant
            .and_then(|v| v.price_override)
            .map(decimal_to_f64)
            .unwrap_or_else(|| decimal_to_f64(p.sale_price));
        let max_stock = variant.map(|v| v.stock_quantity.max(0)).unwrap_or(99);
        let qty = row.quantity.max(1);
        let line_total = unit_price * (qty as f64);

        item_count = item_count.saturating_add(qty);
        subtotal += line_total;

        items.push(CartItemDto {
            id: row.id,
            product_id: p.id,
            product_slug: p.slug.clone(),
            product_name: p.pd_name.clone(),
            product_image: p.pd_image.clone(),
            fabric_type: p.fabric_type.clone(),
            variant_id: variant.map(|v| v.id),
            color_name: variant.and_then(|v| v.color_name.clone()),
            color_hex: variant.and_then(|v| v.color_hex.clone()),
            cut_length_label: variant.and_then(|v| v.cut_length_label.clone()),
            sku: variant.map(|v| v.sku.clone()),
            quantity: qty,
            max_stock,
            unit_price,
            unit_price_display: format_inr(unit_price, true),
            line_total,
            line_total_display: format_inr(line_total, true),
        });
    }

    let shipping_fee = compute_shipping(subtotal);
    let total_amount = subtotal + shipping_fee;

    Ok(CartResponseDto {
        items,
        item_count,
        subtotal,
        subtotal_display: format_inr(subtotal, true),
        shipping_fee,
        shipping_fee_display: format_inr(shipping_fee, true),
        free_shipping_threshold: FREE_SHIPPING_THRESHOLD,
        total_amount,
        total_amount_display: format_inr(total_amount, true),
    })
}

async fn load_order_dto(
    db: &DatabaseConnection,
    order: orders::Model,
) -> Result<PublicOrderDto, (StatusCode, Json<ApiErrorResponse>)> {
    let items_raw = OrderItems::find()
        .filter(order_items::Column::OrderId.eq(order.id))
        .order_by_asc(order_items::Column::CreatedAt)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "loading order items", false))?;

    let payment_raw = Payments::find()
        .filter(payments::Column::OrderId.eq(order.id))
        .order_by_desc(payments::Column::CreatedAt)
        .one(db)
        .await
        .map_err(|e| map_db_error(e, "loading order payment", false))?;

    let subtotal = decimal_to_f64(order.subtotal);
    let shipping_fee = decimal_to_f64(order.shipping_fee);
    let discount_amount = decimal_to_f64(order.discount_amount);
    let total_amount = decimal_to_f64(order.total_amount);

    let tracking_url = build_tracking_url(
        order.courier_name.as_deref(),
        order.tracking_number.as_deref(),
        order.tracking_url,
    );

    let items = items_raw
        .into_iter()
        .map(|i| {
            let up = decimal_to_f64(i.unit_price);
            let tp = decimal_to_f64(i.total_price);
            PublicOrderItemDto {
                id: i.id,
                product_id: i.product_id,
                product_name: i.product_name_snapshot,
                product_image: i.product_image_snapshot,
                variant_label: i.variant_label_snapshot,
                color_hex: i.color_hex_snapshot,
                sku: i.sku_snapshot,
                quantity: i.quantity,
                unit_price: up,
                unit_price_display: format_inr(up, true),
                total_price: tp,
                total_price_display: format_inr(tp, true),
            }
        })
        .collect();

    let payment = payment_raw.map(|p| PublicPaymentSummaryDto {
        gateway: p.gateway,
        payment_method: p.payment_method,
        status: p.status,
        payment_reference: p.payment_reference,
        payment_proof_url: p.payment_proof_url,
        paid_at: p.paid_at.map(|d| d.to_rfc3339()),
    });

    Ok(PublicOrderDto {
        id: order.id,
        order_number: order.order_number,
        order_status: order.order_status,
        payment_status: order.payment_status,
        subtotal,
        subtotal_display: format_inr(subtotal, true),
        shipping_fee,
        shipping_fee_display: format_inr(shipping_fee, true),
        discount_amount,
        total_amount,
        total_amount_display: format_inr(total_amount, true),
        shipping_address: order.shipping_address,
        courier_name: order.courier_name,
        tracking_number: order.tracking_number,
        tracking_url,
        customer_notes: order.customer_notes,
        shipped_at: order.shipped_at.map(|d| d.to_rfc3339()),
        delivered_at: order.delivered_at.map(|d| d.to_rfc3339()),
        created_at: order.created_at.to_rfc3339(),
        items,
        payment,
    })
}

// ---------------------------------------------------------------------------
// Cart Handlers
// ---------------------------------------------------------------------------

pub async fn get_cart(
    session: Session,
    State(state): State<AppState>,
) -> Result<Json<CartResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    Ok(Json(build_cart_response(&state.db, uid).await?))
}

pub async fn add_cart_item(
    session: Session,
    State(state): State<AppState>,
    Json(payload): Json<AddCartItemDto>,
) -> Result<Json<CartResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    let qty_add = payload.quantity.unwrap_or(1).clamp(1, 20);

    let product = Products::find_by_id(payload.product_id)
        .filter(products::Column::IsActive.eq(true))
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "product lookup", false))?
        .ok_or_else(|| not_found("This product is no longer available."))?;

    let variant = match payload.variant_id {
        Some(vid) => {
            let v = ProductVariants::find_by_id(vid)
                .filter(product_variants::Column::ProductId.eq(product.id))
                .one(&state.db)
                .await
                .map_err(|e| map_db_error(e, "variant lookup", false))?
                .ok_or_else(|| bad_request("Selected colour/variant was not found.", Some("variant_id")))?;
            if v.stock_quantity <= 0 {
                return Err(conflict(
                    "Selected colour variant is currently out of stock.",
                    Some("variant_id"),
                    None,
                ));
            }
            Some(v)
        }
        None => None,
    };

    let unit_price = variant
        .as_ref()
        .and_then(|v| v.price_override)
        .unwrap_or(product.sale_price);

    let cart = ensure_user_cart(&state.db, uid).await?;

    let existing = match variant.as_ref().map(|v| v.id) {
        Some(vid) => CartItems::find()
            .filter(cart_items::Column::CartId.eq(cart.id))
            .filter(cart_items::Column::ProductId.eq(product.id))
            .filter(cart_items::Column::VariantId.eq(vid))
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "cart item lookup", false))?,
        None => CartItems::find()
            .filter(cart_items::Column::CartId.eq(cart.id))
            .filter(cart_items::Column::ProductId.eq(product.id))
            .filter(cart_items::Column::VariantId.is_null())
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "cart item lookup", false))?,
    };

    let now = Utc::now().into();
    if let Some(ex) = existing {
        let next_qty = ex.quantity.saturating_add(qty_add).min(20);
        if let Some(ref v) = variant {
            if next_qty > v.stock_quantity {
                return Err(conflict(
                    format!("Only {} piece(s) left in stock for this colour.", v.stock_quantity),
                    Some("quantity"),
                    None,
                ));
            }
        }
        let mut active: cart_items::ActiveModel = ex.into();
        active.quantity = Set(next_qty);
        active.unit_price_at_add = Set(unit_price);
        active.updated_at = Set(now);
        active
            .update(&state.db)
            .await
            .map_err(|e| map_db_error(e, "updating cart item", false))?;
    } else {
        if let Some(ref v) = variant {
            if qty_add > v.stock_quantity {
                return Err(conflict(
                    format!("Only {} piece(s) left in stock for this colour.", v.stock_quantity),
                    Some("quantity"),
                    None,
                ));
            }
        }
        cart_items::ActiveModel {
            id: Set(Uuid::new_v4()),
            cart_id: Set(cart.id),
            product_id: Set(product.id),
            variant_id: Set(variant.map(|v| v.id)),
            quantity: Set(qty_add),
            unit_price_at_add: Set(unit_price),
            created_at: Set(now),
            updated_at: Set(now),
        }
        .insert(&state.db)
        .await
        .map_err(|e| map_db_error(e, "adding cart item", false))?;
    }

    Ok(Json(build_cart_response(&state.db, uid).await?))
}

pub async fn update_cart_item(
    session: Session,
    Path(item_id): Path<Uuid>,
    State(state): State<AppState>,
    Json(payload): Json<UpdateCartItemDto>,
) -> Result<Json<CartResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    let Some(cart) = Carts::find()
        .filter(carts::Column::UserId.eq(uid))
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "cart lookup", false))?
    else {
        return Err(not_found("Cart item not found."));
    };

    let item = CartItems::find_by_id(item_id)
        .filter(cart_items::Column::CartId.eq(cart.id))
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "cart item lookup", false))?
        .ok_or_else(|| not_found("Cart item not found."))?;

    if payload.quantity <= 0 {
        let active: cart_items::ActiveModel = item.into();
        active
            .delete(&state.db)
            .await
            .map_err(|e| map_db_error(e, "removing cart item", true))?;
        return Ok(Json(build_cart_response(&state.db, uid).await?));
    }

    let next_qty = payload.quantity.min(20);
    if let Some(vid) = item.variant_id {
        if let Some(v) = ProductVariants::find_by_id(vid)
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "variant stock check", false))?
        {
            if next_qty > v.stock_quantity {
                return Err(conflict(
                    format!("Only {} piece(s) left in stock.", v.stock_quantity),
                    Some("quantity"),
                    None,
                ));
            }
        }
    }

    let mut active: cart_items::ActiveModel = item.into();
    active.quantity = Set(next_qty);
    active.updated_at = Set(Utc::now().into());
    active
        .update(&state.db)
        .await
        .map_err(|e| map_db_error(e, "updating cart quantity", false))?;

    Ok(Json(build_cart_response(&state.db, uid).await?))
}

pub async fn remove_cart_item(
    session: Session,
    Path(item_id): Path<Uuid>,
    State(state): State<AppState>,
) -> Result<Json<CartResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    if let Some(cart) = Carts::find()
        .filter(carts::Column::UserId.eq(uid))
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "cart lookup", false))?
    {
        CartItems::delete_many()
            .filter(cart_items::Column::Id.eq(item_id))
            .filter(cart_items::Column::CartId.eq(cart.id))
            .exec(&state.db)
            .await
            .map_err(|e| map_db_error(e, "deleting cart item", true))?;
    }
    Ok(Json(build_cart_response(&state.db, uid).await?))
}

// ---------------------------------------------------------------------------
// Wishlist Handlers
// ---------------------------------------------------------------------------

async fn ensure_default_wishlist(
    db: &DatabaseConnection,
    user_id: Uuid,
) -> Result<wishlists::Model, (StatusCode, Json<ApiErrorResponse>)> {
    if let Some(existing) = Wishlists::find()
        .filter(wishlists::Column::UserId.eq(user_id))
        .order_by_asc(wishlists::Column::CreatedAt)
        .one(db)
        .await
        .map_err(|e| map_db_error(e, "wishlist lookup", false))?
    {
        return Ok(existing);
    }
    let now = Utc::now().into();
    wishlists::ActiveModel {
        id: Set(Uuid::new_v4()),
        user_id: Set(user_id),
        name: Set("Saved Favourites".to_string()),
        created_at: Set(now),
        updated_at: Set(now),
    }
    .insert(db)
    .await
    .map_err(|e| map_db_error(e, "wishlist creation", false))
}

async fn build_wishlist_response(
    db: &DatabaseConnection,
    user_id: Uuid,
) -> Result<WishlistResponseDto, (StatusCode, Json<ApiErrorResponse>)> {
    let wl = Wishlists::find()
        .filter(wishlists::Column::UserId.eq(user_id))
        .order_by_asc(wishlists::Column::CreatedAt)
        .one(db)
        .await
        .map_err(|e| map_db_error(e, "wishlist lookup", false))?;

    let Some(wl) = wl else {
        return Ok(WishlistResponseDto { items: vec![] });
    };

    let wl_items = WishlistItems::find()
        .filter(wishlist_items::Column::WishlistId.eq(wl.id))
        .order_by_desc(wishlist_items::Column::CreatedAt)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "loading wishlist items", false))?;

    if wl_items.is_empty() {
        return Ok(WishlistResponseDto { items: vec![] });
    }

    let prod_ids: Vec<Uuid> = wl_items.iter().map(|i| i.product_id).collect();
    let prods = Products::find()
        .filter(products::Column::Id.is_in(prod_ids.clone()))
        .filter(products::Column::IsActive.eq(true))
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "loading wishlist products", false))?;

    let cats = ProductCategories::find()
        .all(db)
        .await
        .unwrap_or_default();
    let cat_lookup: HashMap<Uuid, (String, String)> = cats
        .into_iter()
        .map(|c| (c.id, (c.title.unwrap_or_else(|| c.slug.clone()), c.slug)))
        .collect();

    let vars = ProductVariants::find()
        .filter(product_variants::Column::ProductId.is_in(prod_ids))
        .all(db)
        .await
        .unwrap_or_default();
    let mut var_map: HashMap<Uuid, Vec<product_variants::Model>> = HashMap::new();
    for v in vars {
        var_map.entry(v.product_id).or_default().push(v);
    }

    let empty_ratings = HashMap::new();
    let mut prod_map: HashMap<Uuid, products::Model> = prods.into_iter().map(|p| (p.id, p)).collect();
    let items = wl_items
        .into_iter()
        .filter_map(|wi| {
            let p = prod_map.remove(&wi.product_id)?;
            let pid = p.id;
            Some(build_product_card(
                p,
                &cat_lookup,
                &var_map.remove(&pid).unwrap_or_default(),
                &empty_ratings,
            ))
        })
        .collect();

    Ok(WishlistResponseDto { items })
}

pub async fn get_wishlist(
    session: Session,
    State(state): State<AppState>,
) -> Result<Json<WishlistResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    Ok(Json(build_wishlist_response(&state.db, uid).await?))
}

pub async fn add_wishlist_item(
    session: Session,
    State(state): State<AppState>,
    Json(payload): Json<WishlistToggleDto>,
) -> Result<Json<WishlistResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    let wl = ensure_default_wishlist(&state.db, uid).await?;

    let exists = WishlistItems::find()
        .filter(wishlist_items::Column::WishlistId.eq(wl.id))
        .filter(wishlist_items::Column::ProductId.eq(payload.product_id))
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "wishlist item lookup", false))?;

    if exists.is_none() {
        let p_exists = Products::find_by_id(payload.product_id)
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "product check", false))?;
        if p_exists.is_none() {
            return Err(not_found("Product not found."));
        }
        wishlist_items::ActiveModel {
            id: Set(Uuid::new_v4()),
            wishlist_id: Set(wl.id),
            product_id: Set(payload.product_id),
            created_at: Set(Utc::now().into()),
        }
        .insert(&state.db)
        .await
        .map_err(|e| map_db_error(e, "saving to wishlist", false))?;
    }

    Ok(Json(build_wishlist_response(&state.db, uid).await?))
}

pub async fn remove_wishlist_item(
    session: Session,
    Path(product_id): Path<Uuid>,
    State(state): State<AppState>,
) -> Result<Json<WishlistResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    if let Some(wl) = Wishlists::find()
        .filter(wishlists::Column::UserId.eq(uid))
        .order_by_asc(wishlists::Column::CreatedAt)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "wishlist lookup", false))?
    {
        WishlistItems::delete_many()
            .filter(wishlist_items::Column::WishlistId.eq(wl.id))
            .filter(wishlist_items::Column::ProductId.eq(product_id))
            .exec(&state.db)
            .await
            .map_err(|e| map_db_error(e, "removing wishlist item", true))?;
    }
    Ok(Json(build_wishlist_response(&state.db, uid).await?))
}

// ---------------------------------------------------------------------------
// Customer Addresses CRUD
// ---------------------------------------------------------------------------

pub async fn list_addresses(
    session: Session,
    State(state): State<AppState>,
) -> Result<Json<Vec<CustomerAddressDto>>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    let rows = UserAddresses::find()
        .filter(user_addresses::Column::UserId.eq(uid))
        .order_by_desc(user_addresses::Column::IsDefault)
        .order_by_desc(user_addresses::Column::UpdatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading addresses", false))?;

    Ok(Json(
        rows.into_iter()
            .map(|a| CustomerAddressDto {
                id: a.id,
                address_line_1: a.address_line_1,
                address_line_2: a.address_line_2,
                city: a.city,
                state: a.state,
                pincode: a.pincode,
                is_default: a.is_default,
            })
            .collect(),
    ))
}

pub async fn upsert_address(
    session: Session,
    State(state): State<AppState>,
    Json(payload): Json<UpsertCustomerAddressDto>,
) -> Result<Json<Vec<CustomerAddressDto>>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    let line1 = payload.address_line_1.trim().to_string();
    let line2 = payload
        .address_line_2
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let city = payload.city.trim().to_string();
    let state_name = payload.state.trim().to_string();
    let pincode = payload.pincode.trim().to_string();

    if line1.len() < 4 {
        return Err(bad_request("Please enter your street address.", Some("address_line_1")));
    }
    if city.len() < 2 {
        return Err(bad_request("Please enter your city.", Some("city")));
    }
    if state_name.len() < 2 {
        return Err(bad_request("Please enter your state.", Some("state")));
    }
    if pincode.len() != 6 || !pincode.chars().all(|c| c.is_ascii_digit()) {
        return Err(bad_request("Please enter a valid 6-digit Indian pincode.", Some("pincode")));
    }

    let txn = state
        .db
        .begin()
        .await
        .map_err(|e| map_db_error(e, "starting address transaction", false))?;

    let existing_count = UserAddresses::find()
        .filter(user_addresses::Column::UserId.eq(uid))
        .all(&txn)
        .await
        .map_err(|e| map_db_error(e, "checking addresses", false))?
        .len();

    let make_default = payload.is_default.unwrap_or(existing_count == 0);
    if make_default {
        UserAddresses::update_many()
            .col_expr(user_addresses::Column::IsDefault, sea_orm::sea_query::Expr::value(false))
            .filter(user_addresses::Column::UserId.eq(uid))
            .exec(&txn)
            .await
            .map_err(|e| map_db_error(e, "clearing default address", false))?;
    }

    let now = Utc::now().into();
    if let Some(addr_id) = payload.id {
        let ex = UserAddresses::find_by_id(addr_id)
            .filter(user_addresses::Column::UserId.eq(uid))
            .one(&txn)
            .await
            .map_err(|e| map_db_error(e, "address lookup", false))?
            .ok_or_else(|| not_found("Address not found."))?;
        let mut active: user_addresses::ActiveModel = ex.into();
        active.address_line_1 = Set(line1);
        active.address_line_2 = Set(line2);
        active.city = Set(city);
        active.state = Set(state_name);
        active.pincode = Set(pincode);
        active.is_default = Set(make_default);
        active.updated_at = Set(now);
        active
            .update(&txn)
            .await
            .map_err(|e| map_db_error(e, "updating address", false))?;
    } else {
        user_addresses::ActiveModel {
            id: Set(Uuid::new_v4()),
            user_id: Set(uid),
            address_line_1: Set(line1),
            address_line_2: Set(line2),
            city: Set(city),
            state: Set(state_name),
            pincode: Set(pincode),
            is_default: Set(make_default),
            created_at: Set(now),
            updated_at: Set(now),
        }
        .insert(&txn)
        .await
        .map_err(|e| map_db_error(e, "creating address", false))?;
    }

    txn.commit()
        .await
        .map_err(|e| map_db_error(e, "committing address", false))?;

    list_addresses(session, State(state)).await
}

pub async fn delete_address(
    session: Session,
    Path(addr_id): Path<Uuid>,
    State(state): State<AppState>,
) -> Result<Json<Vec<CustomerAddressDto>>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    UserAddresses::delete_many()
        .filter(user_addresses::Column::Id.eq(addr_id))
        .filter(user_addresses::Column::UserId.eq(uid))
        .exec(&state.db)
        .await
        .map_err(|e| map_db_error(e, "deleting address", true))?;
    list_addresses(session, State(state)).await
}

// ---------------------------------------------------------------------------
// Idempotent Checkout & Customer Orders
// ---------------------------------------------------------------------------

async fn save_payment_proof(
    mut field: axum::extract::multipart::Field<'_>,
) -> Result<String, String> {
    let orig = field.file_name().unwrap_or("proof.jpg").to_string();
    let ext = orig
        .rsplit('.')
        .next()
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    let allowed = matches!(ext.as_str(), "jpg" | "jpeg" | "png" | "webp");
    if !allowed {
        return Err("Payment screenshot must be JPG, PNG, or WEBP.".to_string());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = field.chunk().await.map_err(|e| e.to_string())? {
        bytes.extend_from_slice(&chunk);
        if bytes.len() > MAX_PROOF_BYTES {
            return Err("Payment screenshot must be 8 MB or smaller.".to_string());
        }
    }
    if bytes.is_empty() {
        return Err("Uploaded payment screenshot is empty.".to_string());
    }
    let dir = "media/payments";
    tokio::fs::create_dir_all(dir)
        .await
        .map_err(|e| e.to_string())?;
    let filename = format!("{}-{}.{ext}", Utc::now().timestamp_millis(), Uuid::new_v4().simple());
    let full_path = format!("{dir}/{filename}");
    tokio::fs::write(&full_path, &bytes)
        .await
        .map_err(|e| e.to_string())?;
    Ok(format!("/media/payments/{filename}"))
}

#[derive(Default)]
struct CheckoutInput {
    idempotency_key: Option<String>,
    address_id: Option<Uuid>,
    recipient_name: Option<String>,
    phone: Option<String>,
    address_line_1: Option<String>,
    address_line_2: Option<String>,
    city: Option<String>,
    state: Option<String>,
    pincode: Option<String>,
    payment_method: Option<String>,
    payment_reference: Option<String>,
    payment_proof_url: Option<String>,
    customer_notes: Option<String>,
}

pub async fn checkout(
    session: Session,
    State(state): State<AppState>,
    request: Request,
) -> Result<(StatusCode, Json<CheckoutResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    let header_idem = request
        .headers()
        .get("idempotency-key")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let content_type = request
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    let mut input = CheckoutInput {
        idempotency_key: header_idem,
        ..Default::default()
    };

    if content_type.contains("multipart/form-data") {
        let mut multipart = Multipart::from_request(request, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid checkout form data: {e}"), None))?;

        while let Some(field) = multipart
            .next_field()
            .await
            .map_err(|e| bad_request(format!("Failed reading form field: {e}"), None))?
        {
            let name = field.name().unwrap_or("").to_string();
            let has_file = field
                .file_name()
                .is_some_and(|f| !f.trim().is_empty());
            if has_file && name == "payment_proof" {
                let url = save_payment_proof(field)
                    .await
                    .map_err(|msg| bad_request(msg, Some("payment_proof")))?;
                input.payment_proof_url = Some(url);
                continue;
            }
            let text = field.text().await.unwrap_or_default();
            let val = text.trim();
            if val.is_empty() {
                continue;
            }
            match name.as_str() {
                "idempotency_key" => input.idempotency_key = Some(val.to_string()),
                "address_id" => input.address_id = Uuid::parse_str(val).ok(),
                "recipient_name" => input.recipient_name = Some(val.to_string()),
                "phone" => input.phone = Some(val.to_string()),
                "address_line_1" => input.address_line_1 = Some(val.to_string()),
                "address_line_2" => input.address_line_2 = Some(val.to_string()),
                "city" => input.city = Some(val.to_string()),
                "state" => input.state = Some(val.to_string()),
                "pincode" => input.pincode = Some(val.to_string()),
                "payment_method" => input.payment_method = Some(val.to_string()),
                "payment_reference" => input.payment_reference = Some(val.to_string()),
                "customer_notes" => input.customer_notes = Some(val.to_string()),
                _ => {}
            }
        }
    } else {
        #[derive(serde::Deserialize)]
        struct JsonCheckout {
            idempotency_key: Option<String>,
            address_id: Option<Uuid>,
            recipient_name: Option<String>,
            phone: Option<String>,
            address_line_1: Option<String>,
            address_line_2: Option<String>,
            city: Option<String>,
            state: Option<String>,
            pincode: Option<String>,
            payment_method: Option<String>,
            payment_reference: Option<String>,
            customer_notes: Option<String>,
        }
        let Json(dto) = Json::<JsonCheckout>::from_request(request, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid checkout JSON: {e}"), None))?;
        if input.idempotency_key.is_none() {
            input.idempotency_key = dto.idempotency_key.filter(|s| !s.trim().is_empty());
        }
        input.address_id = dto.address_id;
        input.recipient_name = dto.recipient_name;
        input.phone = dto.phone;
        input.address_line_1 = dto.address_line_1;
        input.address_line_2 = dto.address_line_2;
        input.city = dto.city;
        input.state = dto.state;
        input.pincode = dto.pincode;
        input.payment_method = dto.payment_method;
        input.payment_reference = dto.payment_reference;
        input.customer_notes = dto.customer_notes;
    }

    // Check idempotency key first (fast replay)
    if let Some(ref idem) = input.idempotency_key {
        if let Some(existing) = Orders::find()
            .filter(orders::Column::IdempotencyKey.eq(idem))
            .filter(orders::Column::UserId.eq(uid))
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "checking idempotency", false))?
        {
            let dto = load_order_dto(&state.db, existing).await?;
            return Ok((
                StatusCode::OK,
                Json(CheckoutResponseDto {
                    success: true,
                    idempotent_replay: true,
                    message: "Order already placed (duplicate request safely ignored).".to_string(),
                    order: dto,
                }),
            ));
        }
    }

    // Resolve shipping address snapshot
    let shipping_json = if let Some(aid) = input.address_id {
        let addr = UserAddresses::find_by_id(aid)
            .filter(user_addresses::Column::UserId.eq(uid))
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "loading shipping address", false))?
            .ok_or_else(|| bad_request("Selected delivery address was not found.", Some("address_id")))?;
        serde_json::json!({
            "recipient_name": input.recipient_name.unwrap_or_default(),
            "phone": input.phone.unwrap_or_default(),
            "address_line_1": addr.address_line_1,
            "address_line_2": addr.address_line_2,
            "city": addr.city,
            "state": addr.state,
            "pincode": addr.pincode,
        })
    } else {
        let line1 = input
            .address_line_1
            .map(|s| s.trim().to_string())
            .filter(|s| s.len() >= 4)
            .ok_or_else(|| bad_request("Please select or enter a delivery address.", Some("address_line_1")))?;
        let city = input
            .city
            .map(|s| s.trim().to_string())
            .filter(|s| s.len() >= 2)
            .ok_or_else(|| bad_request("City is required.", Some("city")))?;
        let st = input
            .state
            .map(|s| s.trim().to_string())
            .filter(|s| s.len() >= 2)
            .ok_or_else(|| bad_request("State is required.", Some("state")))?;
        let pin = input
            .pincode
            .map(|s| s.trim().to_string())
            .filter(|s| s.len() == 6 && s.chars().all(|c| c.is_ascii_digit()))
            .ok_or_else(|| bad_request("A valid 6-digit Indian pincode is required.", Some("pincode")))?;
        serde_json::json!({
            "recipient_name": input.recipient_name.unwrap_or_default(),
            "phone": input.phone.unwrap_or_default(),
            "address_line_1": line1,
            "address_line_2": input.address_line_2,
            "city": city,
            "state": st,
            "pincode": pin,
        })
    };

    let pay_method = input
        .payment_method
        .as_deref()
        .unwrap_or("upi")
        .trim()
        .to_ascii_lowercase();
    let (gateway, normalized_method) = match pay_method.as_str() {
        "cod" => ("COD", "cod"),
        "upi" => ("MANUAL_UPI", "upi"),
        "razorpay" => ("RAZORPAY", "upi"),
        _ => return Err(bad_request("Choose UPI or Cash on Delivery.", Some("payment_method"))),
    };

    if normalized_method == "upi"
        && input.payment_reference.as_deref().is_none_or(|s| s.trim().len() < 4)
        && input.payment_proof_url.is_none()
    {
        return Err(bad_request(
            "Please enter your UPI transaction ID (UTR) or upload your payment screenshot.",
            Some("payment_reference"),
        ));
    }

    let txn = state
        .db
        .begin()
        .await
        .map_err(|e| map_db_error(e, "starting checkout transaction", false))?;

    let cart = Carts::find()
        .filter(carts::Column::UserId.eq(uid))
        .one(&txn)
        .await
        .map_err(|e| map_db_error(e, "cart lookup", false))?
        .ok_or_else(|| bad_request("Your bag is empty.", None))?;

    let c_items = CartItems::find()
        .filter(cart_items::Column::CartId.eq(cart.id))
        .all(&txn)
        .await
        .map_err(|e| map_db_error(e, "loading cart items", false))?;

    if c_items.is_empty() {
        return Err(bad_request("Your bag is empty.", None));
    }

    // Lock variants in deterministic UUID order (SELECT ... FOR UPDATE) to prevent overselling & deadlocks
    let mut locked_var_ids: Vec<Uuid> = c_items.iter().filter_map(|i| i.variant_id).collect();
    locked_var_ids.sort();
    locked_var_ids.dedup();

    let mut locked_variants: HashMap<Uuid, product_variants::Model> = HashMap::new();
    for vid in locked_var_ids {
        let v = ProductVariants::find_by_id(vid)
            .lock_exclusive()
            .one(&txn)
            .await
            .map_err(|e| map_db_error(e, "locking variant stock", false))?
            .ok_or_else(|| conflict("One of your selected colours is no longer available.", None, None))?;
        locked_variants.insert(vid, v);
    }

    let prod_ids: Vec<Uuid> = c_items.iter().map(|i| i.product_id).collect();
    let prod_map: HashMap<Uuid, products::Model> = Products::find()
        .filter(products::Column::Id.is_in(prod_ids))
        .filter(products::Column::IsActive.eq(true))
        .all(&txn)
        .await
        .map_err(|e| map_db_error(e, "loading products for checkout", false))?
        .into_iter()
        .map(|p| (p.id, p))
        .collect();

    let mut subtotal = 0.0_f64;
    struct PreparedLine {
        product_id: Uuid,
        variant_id: Option<Uuid>,
        name: String,
        image: String,
        variant_label: Option<String>,
        color_hex: Option<String>,
        sku: Option<String>,
        quantity: i32,
        unit_price: f64,
        total_price: f64,
    }
    let mut lines = Vec::new();

    for ci in c_items {
        let product = prod_map
            .get(&ci.product_id)
            .ok_or_else(|| conflict("A product in your bag is no longer available.", None, None))?;
        let qty = ci.quantity.max(1);
        let (unit_price, variant_label, color_hex, sku) = if let Some(vid) = ci.variant_id {
            let v = locked_variants
                .get_mut(&vid)
                .ok_or_else(|| conflict("Selected variant unavailable.", None, None))?;
            if v.stock_quantity < qty {
                return Err(conflict(
                    format!(
                        "Only {} piece(s) left for {} ({}).",
                        v.stock_quantity,
                        product.pd_name,
                        v.color_name.as_deref().unwrap_or(&v.sku)
                    ),
                    Some("quantity"),
                    None,
                ));
            }
            v.stock_quantity -= qty;
            let remaining = v.stock_quantity;
            let mut active_v: product_variants::ActiveModel = v.clone().into();
            active_v.stock_quantity = Set(remaining);
            active_v.updated_at = Set(Utc::now().into());
            active_v
                .update(&txn)
                .await
                .map_err(|e| map_db_error(e, "decrementing variant stock", false))?;

            let lbl = match (&v.color_name, &v.cut_length_label) {
                (Some(c), Some(l)) => Some(format!("{c} · {l}")),
                (Some(c), None) => Some(c.clone()),
                (None, Some(l)) => Some(l.clone()),
                (None, None) => None,
            };
            (
                v.price_override.map(decimal_to_f64).unwrap_or_else(|| decimal_to_f64(product.sale_price)),
                lbl,
                v.color_hex.clone(),
                Some(v.sku.clone()),
            )
        } else {
            (decimal_to_f64(product.sale_price), None, None, None)
        };

        let line_total = unit_price * (qty as f64);
        subtotal += line_total;
        lines.push(PreparedLine {
            product_id: product.id,
            variant_id: ci.variant_id,
            name: product.pd_name.clone(),
            image: product.pd_image.clone(),
            variant_label,
            color_hex,
            sku,
            quantity: qty,
            unit_price,
            total_price: line_total,
        });
    }

    let shipping_fee = compute_shipping(subtotal);
    let total_amount = subtotal + shipping_fee;
    let now = Utc::now();
    let now_tz = now.into();
    let order_id = Uuid::new_v4();
    let short_hex = &order_id.simple().to_string()[..4].to_ascii_uppercase();
    let order_number = format!("LF-{}-{short_hex}", now.format("%Y%m%d"));

    let inserted_order = orders::ActiveModel {
        id: Set(order_id),
        order_number: Set(order_number.clone()),
        idempotency_key: Set(input.idempotency_key.clone()),
        user_id: Set(uid),
        order_status: Set("PENDING".to_string()),
        payment_status: Set("PENDING".to_string()),
        subtotal: Set(parse_decimal(subtotal, "subtotal")?),
        shipping_fee: Set(parse_decimal(shipping_fee, "shipping_fee")?),
        discount_amount: Set(parse_decimal(0.0, "discount_amount")?),
        total_amount: Set(parse_decimal(total_amount, "total_amount")?),
        shipping_address: Set(shipping_json),
        courier_name: Set(None),
        tracking_number: Set(None),
        tracking_url: Set(None),
        customer_notes: Set(input.customer_notes),
        shipped_at: Set(None),
        delivered_at: Set(None),
        created_at: Set(now_tz),
        updated_at: Set(now_tz),
    }
    .insert(&txn)
    .await;

    let order_model = match inserted_order {
        Ok(m) => m,
        Err(err) => {
            if let Some(ref idem) = input.idempotency_key {
                if let Some(existing) = Orders::find()
                    .filter(orders::Column::IdempotencyKey.eq(idem))
                    .filter(orders::Column::UserId.eq(uid))
                    .one(&state.db)
                    .await
                    .ok()
                    .flatten()
                {
                    let dto = load_order_dto(&state.db, existing).await?;
                    return Ok((
                        StatusCode::OK,
                        Json(CheckoutResponseDto {
                            success: true,
                            idempotent_replay: true,
                            message: "Order already placed.".to_string(),
                            order: dto,
                        }),
                    ));
                }
            }
            return Err(map_db_error(err, "creating order", false));
        }
    };

    for line in lines {
        order_items::ActiveModel {
            id: Set(Uuid::new_v4()),
            order_id: Set(order_id),
            product_id: Set(line.product_id),
            variant_id: Set(line.variant_id),
            product_name_snapshot: Set(line.name),
            product_image_snapshot: Set(Some(line.image)),
            variant_label_snapshot: Set(line.variant_label),
            color_hex_snapshot: Set(line.color_hex),
            sku_snapshot: Set(line.sku),
            quantity: Set(line.quantity),
            unit_price: Set(parse_decimal(line.unit_price, "unit_price")?),
            total_price: Set(parse_decimal(line.total_price, "total_price")?),
            created_at: Set(now_tz),
        }
        .insert(&txn)
        .await
        .map_err(|e| map_db_error(e, "inserting order item", false))?;
    }

    payments::ActiveModel {
        id: Set(Uuid::new_v4()),
        order_id: Set(order_id),
        user_id: Set(uid),
        gateway: Set(gateway.to_string()),
        gateway_order_id: Set(None),
        gateway_payment_id: Set(None),
        gateway_signature: Set(None),
        idempotency_key: Set(input.idempotency_key.map(|k| format!("pay:{k}"))),
        payment_reference: Set(input.payment_reference),
        payment_proof_url: Set(input.payment_proof_url),
        verified_by: Set(None),
        verified_at: Set(None),
        payment_method: Set(normalized_method.to_string()),
        amount: Set(parse_decimal(total_amount, "amount")?),
        currency: Set("INR".to_string()),
        status: Set("CREATED".to_string()),
        failure_reason: Set(None),
        raw_webhook_payload: Set(None),
        paid_at: Set(None),
        created_at: Set(now_tz),
        updated_at: Set(now_tz),
    }
    .insert(&txn)
    .await
    .map_err(|e| map_db_error(e, "recording payment", false))?;

    // Clear user's cart
    CartItems::delete_many()
        .filter(cart_items::Column::CartId.eq(cart.id))
        .exec(&txn)
        .await
        .map_err(|e| map_db_error(e, "clearing cart", true))?;

    // Notify admin bell
    let _ = notifications::ActiveModel {
        id: Set(Uuid::new_v4()),
        user_id: Set(None),
        admin_id: Set(None),
        notification_type: Set("ORDER_PLACED".to_string()),
        title: Set(format!("New Order {order_number}")),
        message: Set(Some(format!(
            "{} via {}",
            format_inr(total_amount, true),
            gateway
        ))),
        reference_id: Set(Some(order_id)),
        is_read: Set(false),
        read_at: Set(None),
        created_at: Set(now_tz),
    }
    .insert(&txn)
    .await;

    txn.commit()
        .await
        .map_err(|e| map_db_error(e, "committing checkout", false))?;

    let dto = load_order_dto(&state.db, order_model).await?;
    Ok((
        StatusCode::CREATED,
        Json(CheckoutResponseDto {
            success: true,
            idempotent_replay: false,
            message: format!("Order {order_number} placed successfully!"),
            order: dto,
        }),
    ))
}

pub async fn list_my_orders(
    session: Session,
    State(state): State<AppState>,
) -> Result<Json<Vec<PublicOrderDto>>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    let rows = Orders::find()
        .filter(orders::Column::UserId.eq(uid))
        .order_by_desc(orders::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading orders", false))?;

    let mut out = Vec::with_capacity(rows.len());
    for o in rows {
        out.push(load_order_dto(&state.db, o).await?);
    }
    Ok(Json(out))
}

pub async fn get_my_order(
    session: Session,
    Path(order_number): Path<String>,
    State(state): State<AppState>,
) -> Result<Json<PublicOrderDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    let order = Orders::find()
        .filter(orders::Column::UserId.eq(uid))
        .filter(orders::Column::OrderNumber.eq(order_number.trim()))
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading order detail", false))?
        .ok_or_else(|| not_found("Order not found."))?;
    Ok(Json(load_order_dto(&state.db, order).await?))
}

// ---------------------------------------------------------------------------
// Reviews & My Enquiries
// ---------------------------------------------------------------------------

pub async fn submit_review(
    session: Session,
    State(state): State<AppState>,
    Json(payload): Json<CreateCustomerReviewDto>,
) -> Result<(StatusCode, Json<serde_json::Value>), (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    if !(1..=5).contains(&payload.rating) {
        return Err(bad_request("Please select a star rating from 1 to 5.", Some("rating")));
    }
    let comment = payload.comment.trim().to_string();
    if comment.len() < 8 {
        return Err(bad_request("Please write at least 8 characters about your weave.", Some("comment")));
    }
    let product = Products::find_by_id(payload.product_id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "product check", false))?
        .ok_or_else(|| not_found("Product not found."))?;

    // Check verified purchase
    let user_order_ids: Vec<Uuid> = Orders::find()
        .filter(orders::Column::UserId.eq(uid))
        .all(&state.db)
        .await
        .unwrap_or_default()
        .into_iter()
        .filter(|o| o.order_status == "DELIVERED" || o.payment_status == "PAID")
        .map(|o| o.id)
        .collect();

    let verified_order_id = if user_order_ids.is_empty() {
        None
    } else {
        OrderItems::find()
            .filter(order_items::Column::OrderId.is_in(user_order_ids))
            .filter(order_items::Column::ProductId.eq(product.id))
            .one(&state.db)
            .await
            .ok()
            .flatten()
            .map(|oi| oi.order_id)
    };

    let now = Utc::now().into();
    let review_id = Uuid::new_v4();
    reviews::ActiveModel {
        id: Set(review_id),
        product_id: Set(product.id),
        user_id: Set(uid),
        order_id: Set(verified_order_id),
        rating: Set(payload.rating),
        comment: Set(Some(comment)),
        is_verified_purchase: Set(verified_order_id.is_some()),
        is_approved: Set(false),
        created_at: Set(now),
        updated_at: Set(now),
    }
    .insert(&state.db)
    .await
    .map_err(|e| map_db_error(e, "submitting review", false))?;

    let _ = notifications::ActiveModel {
        id: Set(Uuid::new_v4()),
        user_id: Set(None),
        admin_id: Set(None),
        notification_type: Set("REVIEW_SUBMITTED".to_string()),
        title: Set(format!("New {}-star review awaiting approval", payload.rating)),
        message: Set(Some(product.pd_name)),
        reference_id: Set(Some(review_id)),
        is_read: Set(false),
        read_at: Set(None),
        created_at: Set(now),
    }
    .insert(&state.db)
    .await;

    Ok((
        StatusCode::CREATED,
        Json(serde_json::json!({
            "success": true,
            "message": "Thank you! Your review has been submitted and will appear once approved."
        })),
    ))
}

pub async fn list_my_enquiries(
    session: Session,
    State(state): State<AppState>,
) -> Result<Json<Vec<CustomerEnquiryDto>>, (StatusCode, Json<ApiErrorResponse>)> {
    let uid = current_user_id(&session).await?;
    let rows = Enquiries::find()
        .filter(enquiries::Column::UserId.eq(uid))
        .order_by_desc(enquiries::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading enquiries", false))?;

    Ok(Json(
        rows.into_iter()
            .map(|e| CustomerEnquiryDto {
                id: e.id,
                enquiry_type: e.enquiry_type,
                subject: e.subject,
                message: e.message,
                status: e.status,
                admin_reply: e.admin_reply,
                replied_at: e.replied_at.map(|d| d.to_rfc3339()),
                created_at: e.created_at.to_rfc3339(),
            })
            .collect(),
    ))
}
