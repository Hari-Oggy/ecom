use axum::{
    extract::{Extension, FromRequest, Multipart, Path, Query, Request, State},
    http::{header, HeaderMap, StatusCode},
    response::Response,
    Json,
};
use chrono::{DateTime, Utc};
use sea_orm::{
    prelude::Decimal, ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, QueryOrder,
    QuerySelect, Set, TransactionTrait,
};
use serde::Deserialize;
use std::collections::HashMap;
use std::str::FromStr;
use tracing::info;
use uuid::Uuid;

use crate::{
    dtos::{
        admin_catalog::PaginationDto,
        admin_orders::{
            BulkOrderSkippedDto, BulkOrderStatusDto, BulkOrderStatusResponseDto, DispatchOrderDto,
            LookupCustomerDto, LookupProductDto, OrderDetailDto, OrderKpiCardDto, OrderLineItemDto,
            OrderLookupOptionsDto, OrderMutationResponseDto, OrderPaymentDto,
            OrderSummaryItemDto, OrderTimelineStepDto, OrdersListQuery, OrdersListResponseDto,
        },
    },
    entities::{
        notifications, order_items, orders, payments,
        prelude::{OrderItems, Orders, Payments, Products, SuperAdmins, Users},
        super_admins,
    },
    handlers::users::AppState,
    utils::{
        db_errors::{bad_request, conflict, map_db_error, not_found, ApiErrorResponse},
        upload_utils::save_catalog_media,
    },
};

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

fn json_str(val: &serde_json::Value, key: &str) -> Option<String> {
    val.get(key)
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
}

/// Automatically constructs official carrier tracking URLs (including India Post Speed/Registered).
pub fn build_tracking_url(courier_name: &str, tracking_number: &str) -> Option<String> {
    let num = tracking_number.trim();
    if num.is_empty() {
        return None;
    }
    let lower = courier_name.to_ascii_lowercase();
    if lower.contains("india post") || lower.contains("speed post") || lower.contains("registered") {
        Some(format!(
            "https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx?id={num}"
        ))
    } else if lower.contains("delhivery") {
        Some(format!("https://www.delhivery.com/track/package/{num}"))
    } else if lower.contains("bluedart") || lower.contains("blue dart") {
        Some(format!("https://www.bluedart.com/tracking?awb={num}"))
    } else if lower.contains("dtdc") {
        Some(format!("https://www.dtdc.in/tracking.asp?strCnno={num}"))
    } else {
        None
    }
}

/// Enforces legal order fulfillment state transitions so stale/double clicks cannot corrupt state.
pub fn validate_order_transition(current: &str, next: &str) -> Result<(), String> {
    let c = current.trim().to_ascii_uppercase();
    let n = next.trim().to_ascii_uppercase();
    if !matches!(n.as_str(), "PENDING" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "CANCELLED") {
        return Err(format!("Unsupported order status '{next}'."));
    }
    if c == n {
        return Ok(());
    }
    let allowed = match c.as_str() {
        "PENDING" => matches!(n.as_str(), "CONFIRMED" | "SHIPPED" | "CANCELLED"),
        "CONFIRMED" | "PROCESSING" | "READY_TO_SHIP" => {
            matches!(n.as_str(), "SHIPPED" | "DELIVERED" | "CANCELLED")
        }
        "SHIPPED" | "IN_TRANSIT" => matches!(n.as_str(), "DELIVERED" | "CANCELLED"),
        "DELIVERED" => false,
        "CANCELLED" => false,
        _ => true,
    };
    if allowed {
        Ok(())
    } else {
        Err(format!("Invalid status transition from '{c}' to '{n}'."))
    }
}

fn generate_order_number() -> String {
    let date = Utc::now().format("%Y%m%d");
    let suffix = &Uuid::new_v4().simple().to_string()[..4].to_ascii_uppercase();
    format!("LF-{date}-{suffix}")
}

fn csv_escape(raw: &str) -> String {
    let mut s = raw.replace('"', "\"\"");
    if s.starts_with('=') || s.starts_with('+') || s.starts_with('-') || s.starts_with('@') {
        s.insert(0, '\'');
    }
    format!("\"{s}\"")
}

fn extract_idempotency_key(headers: &HeaderMap, body_key: Option<String>) -> Option<String> {
    body_key
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| {
            headers
                .get("idempotency-key")
                .and_then(|v| v.to_str().ok())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(ToOwned::to_owned)
        })
}

async fn load_order_detail_dto(
    db: &sea_orm::DatabaseConnection,
    order: orders::Model,
) -> Result<OrderDetailDto, (StatusCode, Json<ApiErrorResponse>)> {
    let user_opt = Users::find_by_id(order.user_id)
        .one(db)
        .await
        .map_err(|e| map_db_error(e, "order customer lookup", false))?;

    let (customer_name, customer_email, customer_phone) = user_opt
        .map(|u| (u.username, u.email, u.phone))
        .unwrap_or_else(|| ("Customer".to_string(), String::new(), None));

    let items_rows = OrderItems::find()
        .filter(order_items::Column::OrderId.eq(order.id))
        .order_by_asc(order_items::Column::CreatedAt)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "order items lookup", false))?;

    let payment_rows = Payments::find()
        .filter(payments::Column::OrderId.eq(order.id))
        .order_by_desc(payments::Column::CreatedAt)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "order payments lookup", false))?;

    let admins = SuperAdmins::find()
        .all(db)
        .await
        .unwrap_or_default();
    let admin_map: HashMap<i32, String> = admins.into_iter().map(|a| (a.id, a.username)).collect();

    let items: Vec<OrderLineItemDto> = items_rows
        .into_iter()
        .map(|i| {
            let up = decimal_to_f64(i.unit_price);
            let tp = decimal_to_f64(i.total_price);
            OrderLineItemDto {
                id: i.id,
                product_id: i.product_id,
                product_name_snapshot: i.product_name_snapshot,
                product_image_snapshot: i.product_image_snapshot,
                quantity: i.quantity,
                unit_price: up,
                unit_price_display: format_inr(up, true),
                total_price: tp,
                total_price_display: format_inr(tp, true),
            }
        })
        .collect();

    let payments: Vec<OrderPaymentDto> = payment_rows
        .into_iter()
        .map(|p| {
            let amt = decimal_to_f64(p.amount);
            let verified_by_name = p.verified_by.and_then(|aid| admin_map.get(&aid).cloned());
            OrderPaymentDto {
                id: p.id,
                gateway: p.gateway,
                gateway_order_id: p.gateway_order_id,
                gateway_payment_id: p.gateway_payment_id,
                payment_method: p.payment_method,
                payment_reference: p.payment_reference,
                payment_proof_url: p.payment_proof_url,
                amount: amt,
                amount_display: format_inr(amt, true),
                currency: p.currency,
                status: p.status,
                failure_reason: p.failure_reason,
                raw_webhook_payload: p.raw_webhook_payload,
                verified_by: p.verified_by,
                verified_by_name,
                verified_at: p.verified_at.map(|d| d.to_utc()),
                paid_at: p.paid_at.map(|d| d.to_utc()),
                created_at: p.created_at.to_utc(),
            }
        })
        .collect();

    let latest_paid_at = payments.iter().find_map(|p| p.paid_at);
    let is_cancelled = order.order_status.eq_ignore_ascii_case("CANCELLED");

    let timeline = vec![
        OrderTimelineStepDto {
            key: "placed",
            label: "01 • Placed",
            completed: true,
            timestamp: Some(order.created_at.to_utc()),
            detail: format!("Order #{} recorded", order.order_number),
        },
        OrderTimelineStepDto {
            key: "paid",
            label: "02 • Payment",
            completed: matches!(
                order.payment_status.to_ascii_uppercase().as_str(),
                "PAID" | "CAPTURED"
            ),
            timestamp: latest_paid_at,
            detail: format!("Payment status: {}", order.payment_status),
        },
        OrderTimelineStepDto {
            key: "shipped",
            label: if is_cancelled { "03 • Cancelled" } else { "03 • Shipped" },
            completed: order.shipped_at.is_some()
                || matches!(order.order_status.to_ascii_uppercase().as_str(), "SHIPPED" | "DELIVERED" | "CANCELLED"),
            timestamp: order.shipped_at.map(|d| d.to_utc()),
            detail: if is_cancelled {
                "Order cancelled".to_string()
            } else {
                order
                    .courier_name
                    .clone()
                    .unwrap_or_else(|| "Awaiting carrier assignment".to_string())
            },
        },
        OrderTimelineStepDto {
            key: "delivered",
            label: "04 • Delivered",
            completed: order.delivered_at.is_some()
                || order.order_status.eq_ignore_ascii_case("DELIVERED"),
            timestamp: order.delivered_at.map(|d| d.to_utc()),
            detail: if order.delivered_at.is_some() {
                "Delivered to customer".to_string()
            } else {
                "Pending delivery".to_string()
            },
        },
    ];

    let subtotal = decimal_to_f64(order.subtotal);
    let shipping_fee = decimal_to_f64(order.shipping_fee);
    let discount_amount = decimal_to_f64(order.discount_amount);
    let total_amount = decimal_to_f64(order.total_amount);

    Ok(OrderDetailDto {
        id: order.id,
        order_number: order.order_number,
        user_id: order.user_id,
        customer_name,
        customer_email,
        customer_phone,
        order_status: order.order_status,
        payment_status: order.payment_status,
        subtotal,
        subtotal_display: format_inr(subtotal, true),
        shipping_fee,
        shipping_fee_display: format_inr(shipping_fee, true),
        discount_amount,
        discount_amount_display: format_inr(discount_amount, true),
        total_amount,
        total_display: format_inr(total_amount, true),
        shipping_address: order.shipping_address,
        courier_name: order.courier_name,
        tracking_number: order.tracking_number,
        tracking_url: order.tracking_url,
        customer_notes: order.customer_notes,
        shipped_at: order.shipped_at.map(|d| d.to_utc()),
        delivered_at: order.delivered_at.map(|d| d.to_utc()),
        created_at: order.created_at.to_utc(),
        updated_at: order.updated_at.to_utc(),
        items,
        payments,
        timeline,
    })
}

async fn load_enriched_summaries(
    db: &sea_orm::DatabaseConnection,
) -> Result<(Vec<OrderSummaryItemDto>, Vec<OrderKpiCardDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let all_orders = Orders::find()
        .order_by_desc(orders::Column::CreatedAt)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "orders list", false))?;

    let all_payments = Payments::find()
        .order_by_desc(payments::Column::CreatedAt)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "payments list", false))?;

    let all_items = OrderItems::find()
        .order_by_asc(order_items::Column::CreatedAt)
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "order items list", false))?;

    let all_users = Users::find()
        .all(db)
        .await
        .map_err(|e| map_db_error(e, "users lookup", false))?;

    let user_map: HashMap<Uuid, (String, String, Option<String>)> = all_users
        .into_iter()
        .map(|u| (u.id, (u.username, u.email, u.phone)))
        .collect();

    let mut latest_pay_map: HashMap<Uuid, &payments::Model> = HashMap::new();
    for p in &all_payments {
        latest_pay_map.entry(p.order_id).or_insert(p);
    }

    let mut item_count_map: HashMap<Uuid, i64> = HashMap::new();
    let mut first_item_map: HashMap<Uuid, String> = HashMap::new();
    for item in &all_items {
        let entry = item_count_map.entry(item.order_id).or_insert(0);
        *entry = entry.saturating_add(i64::from(item.quantity));
        first_item_map
            .entry(item.order_id)
            .or_insert_with(|| item.product_name_snapshot.clone());
    }

    let mut total_revenue = 0.0_f64;
    let mut upi_count = 0_i64;
    let mut upi_amount = 0.0_f64;
    let mut manual_count = 0_i64;
    let mut manual_awaiting = 0_i64;
    let mut transit_count = 0_i64;
    let mut delivered_count = 0_i64;
    let mut failed_count = 0_i64;

    let summaries: Vec<OrderSummaryItemDto> = all_orders
        .iter()
        .map(|ord| {
            let (customer_name, customer_email, customer_phone) = user_map
                .get(&ord.user_id)
                .cloned()
                .unwrap_or_else(|| ("Customer".to_string(), String::new(), None));
            let pay = latest_pay_map.get(&ord.id).copied();
            let total = decimal_to_f64(ord.total_amount);
            total_revenue += total;

            let gw_upper = pay
                .map(|p| p.gateway.to_ascii_uppercase())
                .unwrap_or_default();
            let method_upper = pay
                .map(|p| p.payment_method.to_ascii_uppercase())
                .unwrap_or_default();
            let pay_st_upper = pay
                .map(|p| p.status.to_ascii_uppercase())
                .unwrap_or_else(|| ord.payment_status.to_ascii_uppercase());
            let ord_st_upper = ord.order_status.to_ascii_uppercase();

            if method_upper == "UPI" && matches!(pay_st_upper.as_str(), "CAPTURED" | "PAID") {
                upi_count += 1;
                upi_amount += total;
            }
            if matches!(gw_upper.as_str(), "MANUAL" | "BANK_TRANSFER") {
                manual_count += 1;
                if matches!(pay_st_upper.as_str(), "CREATED" | "AUTHORIZED" | "PENDING") {
                    manual_awaiting += 1;
                }
            }
            if matches!(ord_st_upper.as_str(), "SHIPPED" | "IN_TRANSIT") {
                transit_count += 1;
            }
            if ord_st_upper == "DELIVERED" {
                delivered_count += 1;
            }
            if pay_st_upper == "FAILED" {
                failed_count += 1;
            }

            OrderSummaryItemDto {
                id: ord.id,
                order_number: ord.order_number.clone(),
                user_id: ord.user_id,
                customer_name,
                customer_email,
                customer_phone,
                shipping_city: json_str(&ord.shipping_address, "city"),
                shipping_state: json_str(&ord.shipping_address, "state"),
                shipping_pincode: json_str(&ord.shipping_address, "pincode"),
                order_status: ord.order_status.clone(),
                payment_status: ord.payment_status.clone(),
                item_count: *item_count_map.get(&ord.id).unwrap_or(&0),
                first_item_name: first_item_map.get(&ord.id).cloned(),
                subtotal: decimal_to_f64(ord.subtotal),
                shipping_fee: decimal_to_f64(ord.shipping_fee),
                discount_amount: decimal_to_f64(ord.discount_amount),
                total_amount: total,
                total_display: format_inr(total, true),
                gateway: pay.map(|p| p.gateway.clone()),
                payment_method: pay.map(|p| p.payment_method.to_ascii_uppercase()),
                latest_payment_status: pay.map(|p| p.status.clone()),
                payment_reference: pay.and_then(|p| p.payment_reference.clone()),
                courier_name: ord.courier_name.clone(),
                tracking_number: ord.tracking_number.clone(),
                tracking_url: ord.tracking_url.clone(),
                shipped_at: ord.shipped_at.map(|d| d.to_utc()),
                delivered_at: ord.delivered_at.map(|d| d.to_utc()),
                created_at: ord.created_at.to_utc(),
                updated_at: ord.updated_at.to_utc(),
            }
        })
        .collect();

    let kpi_cards = vec![
        OrderKpiCardDto {
            key: "total",
            title: "Total Orders",
            primary_value: summaries.len().to_string(),
            secondary_value: format_inr(total_revenue, false),
            filter_key: "ALL",
            tone: "primary",
        },
        OrderKpiCardDto {
            key: "upi",
            title: "UPI Paid",
            primary_value: upi_count.to_string(),
            secondary_value: format_inr(upi_amount, false),
            filter_key: "UPI",
            tone: "positive",
        },
        OrderKpiCardDto {
            key: "manual",
            title: "Manual Paid / Verify",
            primary_value: manual_count.to_string(),
            secondary_value: format!("{manual_awaiting} awaiting"),
            filter_key: "MANUAL",
            tone: if manual_awaiting > 0 { "warning" } else { "neutral" },
        },
        OrderKpiCardDto {
            key: "transit",
            title: "In Transit (Post/Courier)",
            primary_value: transit_count.to_string(),
            secondary_value: "India Post • Courier".to_string(),
            filter_key: "TRANSIT",
            tone: "secondary",
        },
        OrderKpiCardDto {
            key: "alerts",
            title: "Delivered & Alerts",
            primary_value: delivered_count.to_string(),
            secondary_value: format!("{failed_count} failed"),
            filter_key: "ALERTS",
            tone: if failed_count > 0 { "error" } else { "positive" },
        },
    ];

    Ok((summaries, kpi_cards))
}

fn apply_order_filters(summaries: &mut Vec<OrderSummaryItemDto>, query: &OrdersListQuery) {
    let search_q = query
        .search
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty());
    let status_f = query
        .status
        .as_deref()
        .map(|s| s.trim().to_ascii_uppercase())
        .unwrap_or_else(|| "ALL".to_string());
    let pay_f = query
        .payment_filter
        .as_deref()
        .map(|s| s.trim().to_ascii_uppercase())
        .unwrap_or_else(|| "ALL".to_string());
    let carrier_f = query
        .carrier
        .as_deref()
        .map(|s| s.trim().to_ascii_uppercase())
        .unwrap_or_else(|| "ALL".to_string());

    summaries.retain(|o| {
        if let Some(ref q) = search_q {
            let hit = o.order_number.to_ascii_lowercase().contains(q)
                || o.customer_name.to_ascii_lowercase().contains(q)
                || o.customer_email.to_ascii_lowercase().contains(q)
                || o.payment_reference
                    .as_deref()
                    .map(|r| r.to_ascii_lowercase().contains(q))
                    .unwrap_or(false)
                || o.tracking_number
                    .as_deref()
                    .map(|t| t.to_ascii_lowercase().contains(q))
                    .unwrap_or(false)
                || o.courier_name
                    .as_deref()
                    .map(|c| c.to_ascii_lowercase().contains(q))
                    .unwrap_or(false);
            if !hit {
                return false;
            }
        }
        if status_f != "ALL" && o.order_status.to_ascii_uppercase() != status_f {
            return false;
        }
        let gw = o.gateway.as_deref().unwrap_or("").to_ascii_uppercase();
        let method = o.payment_method.as_deref().unwrap_or("").to_ascii_uppercase();
        let pst = o
            .latest_payment_status
            .as_deref()
            .unwrap_or(&o.payment_status)
            .to_ascii_uppercase();
        let pay_ok = match pay_f.as_str() {
            "UPI" => method == "UPI",
            "MANUAL_PAID" => {
                matches!(gw.as_str(), "MANUAL" | "BANK_TRANSFER")
                    && matches!(pst.as_str(), "CAPTURED" | "PAID")
            }
            "MANUAL_VERIFY" => {
                matches!(gw.as_str(), "MANUAL" | "BANK_TRANSFER")
                    && matches!(pst.as_str(), "CREATED" | "AUTHORIZED" | "PENDING")
            }
            "COD" => gw == "COD" || method == "COD",
            "CARD_NB" => matches!(method.as_str(), "CARD" | "NETBANKING" | "NB" | "WALLET"),
            "FAILED" => pst == "FAILED",
            _ => true,
        };
        let carrier_ok = match carrier_f.as_str() {
            "INDIA_POST" => o
                .courier_name
                .as_deref()
                .map(|c| c.to_ascii_lowercase().contains("india post") || c.to_ascii_lowercase().contains("post"))
                .unwrap_or(false),
            "DELHIVERY" => o
                .courier_name
                .as_deref()
                .map(|c| c.to_ascii_lowercase().contains("delhivery"))
                .unwrap_or(false),
            "BLUEDART" => o
                .courier_name
                .as_deref()
                .map(|c| c.to_ascii_lowercase().contains("bluedart") || c.to_ascii_lowercase().contains("blue dart"))
                .unwrap_or(false),
            "DTDC" => o
                .courier_name
                .as_deref()
                .map(|c| c.to_ascii_lowercase().contains("dtdc"))
                .unwrap_or(false),
            "UNASSIGNED" => o
                .courier_name
                .as_deref()
                .map(|c| c.trim().is_empty())
                .unwrap_or(true),
            _ => true,
        };
        pay_ok && carrier_ok
    });
}

/// GET /api/admin/orders
pub async fn list_orders(
    Query(query): Query<OrdersListQuery>,
    State(state): State<AppState>,
) -> Result<Json<OrdersListResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let limit = query.limit.unwrap_or(10).clamp(1, 100);
    let requested_page = query.page.unwrap_or(1).max(1);

    let (mut summaries, kpi_cards) = load_enriched_summaries(&state.db).await?;
    apply_order_filters(&mut summaries, &query);

    let total = summaries.len() as u64;
    let total_pages = if total == 0 { 1 } else { total.div_ceil(limit) };
    let page = requested_page.clamp(1, total_pages);
    let offset = ((page - 1) * limit) as usize;
    let items: Vec<OrderSummaryItemDto> = summaries
        .drain(..)
        .skip(offset)
        .take(limit as usize)
        .collect();

    Ok(Json(OrdersListResponseDto {
        success: true,
        kpi_cards,
        items,
        pagination: PaginationDto {
            page,
            limit,
            total_items: total,
            total_pages,
        },
    }))
}

/// GET /api/admin/orders/lookup-options
pub async fn get_order_lookup_options(
    State(state): State<AppState>,
) -> Result<Json<OrderLookupOptionsDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let users = Users::find()
        .order_by_asc(crate::entities::users::Column::Username)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "customers lookup", false))?;

    let products = Products::find()
        .filter(crate::entities::products::Column::IsActive.eq(true))
        .order_by_asc(crate::entities::products::Column::PdName)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "products lookup", false))?;

    Ok(Json(OrderLookupOptionsDto {
        success: true,
        customers: users
            .into_iter()
            .map(|u| LookupCustomerDto {
                id: u.id,
                username: u.username,
                email: u.email,
                phone: u.phone,
            })
            .collect(),
        products: products
            .into_iter()
            .map(|p| {
                let sale = decimal_to_f64(p.sale_price);
                LookupProductDto {
                    id: p.id,
                    pd_name: p.pd_name,
                    sale_price: sale,
                    sale_price_display: format_inr(sale, true),
                    pd_image: p.pd_image,
                }
            })
            .collect(),
    }))
}

/// GET /api/admin/orders/export
pub async fn export_orders_csv(
    Query(query): Query<OrdersListQuery>,
    State(state): State<AppState>,
) -> Result<Response, (StatusCode, Json<ApiErrorResponse>)> {
    let (mut summaries, _) = load_enriched_summaries(&state.db).await?;
    apply_order_filters(&mut summaries, &query);

    let mut csv = String::from(
        "Order Number,Created At,Customer,Email,City,State,Pincode,Items,Gateway,Method,Payment Status,UTR/Ref,Order Status,Courier,Tracking Number,Total INR\n",
    );
    for o in summaries {
        let row = [
            csv_escape(&o.order_number),
            csv_escape(&o.created_at.to_rfc3339()),
            csv_escape(&o.customer_name),
            csv_escape(&o.customer_email),
            csv_escape(o.shipping_city.as_deref().unwrap_or("")),
            csv_escape(o.shipping_state.as_deref().unwrap_or("")),
            csv_escape(o.shipping_pincode.as_deref().unwrap_or("")),
            csv_escape(&o.item_count.to_string()),
            csv_escape(o.gateway.as_deref().unwrap_or("")),
            csv_escape(o.payment_method.as_deref().unwrap_or("")),
            csv_escape(o.latest_payment_status.as_deref().unwrap_or(&o.payment_status)),
            csv_escape(o.payment_reference.as_deref().unwrap_or("")),
            csv_escape(&o.order_status),
            csv_escape(o.courier_name.as_deref().unwrap_or("")),
            csv_escape(o.tracking_number.as_deref().unwrap_or("")),
            csv_escape(&format!("{:.2}", o.total_amount)),
        ]
        .join(",");
        csv.push_str(&row);
        csv.push('\n');
    }

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "text/csv; charset=utf-8")
        .header(
            header::CONTENT_DISPOSITION,
            "attachment; filename=\"lunara-orders-manifest.csv\"",
        )
        .body(axum::body::Body::from(csv))
        .map_err(|_| bad_request("Failed to assemble CSV manifest.", None))
}

/// GET /api/admin/orders/{id}
pub async fn get_order_detail(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
) -> Result<Json<OrderMutationResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let order = Orders::find_by_id(id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "order lookup", false))?
        .ok_or_else(|| not_found("Order not found."))?;
    let dto = load_order_detail_dto(&state.db, order).await?;
    Ok(Json(OrderMutationResponseDto {
        success: true,
        action: "updated",
        deduplicated: false,
        message: "Order details retrieved.".to_string(),
        data: dto,
    }))
}

#[derive(Deserialize)]
struct ManualOrderLineInput {
    product_id: Uuid,
    quantity: i32,
}

#[derive(Default)]
struct ParsedOrderUpsert {
    id: Option<Uuid>,
    idempotency_key: Option<String>,
    user_id: Option<Uuid>,
    items: Vec<ManualOrderLineInput>,
    shipping_fee: f64,
    discount_amount: f64,
    shipping_address: Option<serde_json::Value>,
    customer_notes: Option<String>,
    gateway: String,
    payment_method: String,
    payment_reference: Option<String>,
    payment_proof_url: Option<String>,
    mark_verified: bool,
    order_status: Option<String>,
    expected_updated_at: Option<DateTime<Utc>>,
}

/// POST /api/admin/orders
/// Unified create/update upsert endpoint with **idempotency deduplication**,
/// authoritative server-side price/total computation, transaction safety, and optimistic concurrency.
pub async fn upsert_order(
    Extension(admin): Extension<super_admins::Model>,
    State(state): State<AppState>,
    request: Request,
) -> Result<(StatusCode, Json<OrderMutationResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let req_headers = request.headers().clone();
    let content_type = req_headers
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    let mut parsed = ParsedOrderUpsert {
        gateway: "MANUAL".to_string(),
        payment_method: "upi".to_string(),
        ..Default::default()
    };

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

            if has_file && name == "payment_proof" {
                let (_, url) = save_catalog_media(field, "payments", false)
                    .await
                    .map_err(|msg| bad_request(msg, Some("payment_proof")))?;
                parsed.payment_proof_url = Some(url);
                continue;
            }

            let val = field.text().await.unwrap_or_default().trim().to_string();
            match name.as_str() {
                "id" if !val.is_empty() => {
                    parsed.id = Some(
                        Uuid::parse_str(&val)
                            .map_err(|_| bad_request("Invalid order id UUID.", Some("id")))?,
                    );
                }
                "idempotency_key" if !val.is_empty() => parsed.idempotency_key = Some(val),
                "user_id" if !val.is_empty() => {
                    parsed.user_id = Some(
                        Uuid::parse_str(&val)
                            .map_err(|_| bad_request("Invalid customer user_id UUID.", Some("user_id")))?,
                    );
                }
                "items" if !val.is_empty() => {
                    parsed.items = serde_json::from_str(&val)
                        .map_err(|e| bad_request(format!("Invalid order items JSON: {e}"), Some("items")))?;
                }
                "shipping_fee" if !val.is_empty() => {
                    parsed.shipping_fee = val.parse::<f64>().map_err(|_| {
                        bad_request("Shipping fee must be a valid number.", Some("shipping_fee"))
                    })?;
                }
                "discount_amount" if !val.is_empty() => {
                    parsed.discount_amount = val.parse::<f64>().map_err(|_| {
                        bad_request("Discount must be a valid number.", Some("discount_amount"))
                    })?;
                }
                "shipping_address" if !val.is_empty() => {
                    parsed.shipping_address = Some(serde_json::from_str(&val).map_err(|e| {
                        bad_request(format!("Invalid shipping address JSON: {e}"), Some("shipping_address"))
                    })?);
                }
                "customer_notes" => {
                    parsed.customer_notes = if val.is_empty() { None } else { Some(val) };
                }
                "gateway" if !val.is_empty() => parsed.gateway = val.to_ascii_uppercase(),
                "payment_method" if !val.is_empty() => {
                    parsed.payment_method = val.to_ascii_lowercase()
                }
                "payment_reference" if !val.is_empty() => parsed.payment_reference = Some(val),
                "mark_verified" => {
                    parsed.mark_verified = matches!(
                        val.to_ascii_lowercase().as_str(),
                        "true" | "1" | "yes" | "on"
                    );
                }
                "order_status" if !val.is_empty() => {
                    parsed.order_status = Some(val.to_ascii_uppercase())
                }
                "expected_updated_at" if !val.is_empty() => {
                    parsed.expected_updated_at = DateTime::parse_from_rfc3339(&val)
                        .ok()
                        .map(|d| d.to_utc());
                }
                _ => {}
            }
        }
    } else {
        #[derive(Deserialize)]
        struct JsonOrderUpsert {
            id: Option<Uuid>,
            idempotency_key: Option<String>,
            user_id: Option<Uuid>,
            items: Option<Vec<ManualOrderLineInput>>,
            shipping_fee: Option<f64>,
            discount_amount: Option<f64>,
            shipping_address: Option<serde_json::Value>,
            customer_notes: Option<String>,
            gateway: Option<String>,
            payment_method: Option<String>,
            payment_reference: Option<String>,
            mark_verified: Option<bool>,
            order_status: Option<String>,
            expected_updated_at: Option<DateTime<Utc>>,
        }
        let Json(dto) = Json::<JsonOrderUpsert>::from_request(request, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid JSON payload: {e}"), None))?;

        parsed.id = dto.id;
        parsed.idempotency_key = dto.idempotency_key;
        parsed.user_id = dto.user_id;
        parsed.items = dto.items.unwrap_or_default();
        parsed.shipping_fee = dto.shipping_fee.unwrap_or(0.0);
        parsed.discount_amount = dto.discount_amount.unwrap_or(0.0);
        parsed.shipping_address = dto.shipping_address;
        parsed.customer_notes = dto.customer_notes.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
        if let Some(g) = dto.gateway.filter(|s| !s.trim().is_empty()) {
            parsed.gateway = g.trim().to_ascii_uppercase();
        }
        if let Some(m) = dto.payment_method.filter(|s| !s.trim().is_empty()) {
            parsed.payment_method = m.trim().to_ascii_lowercase();
        }
        parsed.payment_reference = dto
            .payment_reference
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        parsed.mark_verified = dto.mark_verified.unwrap_or(false);
        parsed.order_status = dto.order_status.map(|s| s.trim().to_ascii_uppercase());
        parsed.expected_updated_at = dto.expected_updated_at;
    }

    let idemp_key = extract_idempotency_key(&req_headers, parsed.idempotency_key);

    // ---- UPDATE path (locked FOR UPDATE + optimistic concurrency check) ----
    if let Some(order_id) = parsed.id {
        let txn = state
            .db
            .begin()
            .await
            .map_err(|e| map_db_error(e, "order update transaction", false))?;

        let existing = Orders::find_by_id(order_id)
            .lock_exclusive()
            .one(&txn)
            .await
            .map_err(|e| map_db_error(e, "order lock lookup", false))?
            .ok_or_else(|| not_found("Order not found."))?;

        if let Some(expected_ts) = parsed.expected_updated_at {
            if existing.updated_at.to_utc() != expected_ts {
                let _ = txn.rollback().await;
                return Err(conflict(
                    "This order was modified by another action or tab. Refresh the order and try again.",
                    Some("expected_updated_at"),
                    None,
                ));
            }
        }

        let mut active: orders::ActiveModel = existing.clone().into();
        if let Some(addr) = parsed.shipping_address {
            active.shipping_address = Set(addr);
        }
        if parsed.customer_notes.is_some() {
            active.customer_notes = Set(parsed.customer_notes);
        }
        if let Some(next_status) = parsed.order_status {
            if let Err(msg) = validate_order_transition(&existing.order_status, &next_status) {
                let _ = txn.rollback().await;
                return Err(conflict(msg, Some("order_status"), None));
            }
            active.order_status = Set(next_status);
        }
        active.updated_at = Set(Utc::now().into());

        let updated = active
            .update(&txn)
            .await
            .map_err(|e| map_db_error(e, "order update", false))?;
        txn.commit()
            .await
            .map_err(|e| map_db_error(e, "order update commit", false))?;

        let dto = load_order_detail_dto(&state.db, updated).await?;
        return Ok((
            StatusCode::OK,
            Json(OrderMutationResponseDto {
                success: true,
                action: "updated",
                deduplicated: false,
                message: "Order updated successfully.".to_string(),
                data: dto,
            }),
        ));
    }

    // ---- CREATE path with Idempotency Key deduplication ----
    if let Some(ref key) = idemp_key {
        if let Some(existing_order) = Orders::find()
            .filter(orders::Column::IdempotencyKey.eq(key))
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "idempotency check", false))?
        {
            info!("deduplicated duplicate manual order submission for idempotency_key={key}");
            let dto = load_order_detail_dto(&state.db, existing_order).await?;
            return Ok((
                StatusCode::OK,
                Json(OrderMutationResponseDto {
                    success: true,
                    action: "existing",
                    deduplicated: true,
                    message: "Duplicate request prevented — returning the existing order.".to_string(),
                    data: dto,
                }),
            ));
        }
    }

    let user_id = parsed
        .user_id
        .ok_or_else(|| bad_request("Please select a customer for this order.", Some("user_id")))?;
    if parsed.items.is_empty() {
        return Err(bad_request("Add at least one product line item.", Some("items")));
    }
    if parsed.shipping_fee < 0.0 || parsed.discount_amount < 0.0 {
        return Err(bad_request(
            "Shipping fee and discount must be zero or positive.",
            Some("shipping_fee"),
        ));
    }
    if !matches!(
        parsed.gateway.as_str(),
        "MANUAL" | "BANK_TRANSFER" | "RAZORPAY" | "CASHFREE" | "STRIPE" | "COD"
    ) {
        return Err(bad_request("Unsupported payment gateway.", Some("gateway")));
    }

    // Verify customer exists
    let _customer = Users::find_by_id(user_id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "customer lookup", false))?
        .ok_or_else(|| bad_request("Selected customer does not exist.", Some("user_id")))?;

    // Check duplicate payment reference (UTR) for manual/UPI safety
    if let Some(ref pref) = parsed.payment_reference {
        let dup_ref = Payments::find()
            .filter(payments::Column::PaymentReference.eq(pref))
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "payment reference check", false))?;
        if dup_ref.is_some() {
            return Err(conflict(
                format!("Payment reference / UTR '{pref}' is already recorded on another payment."),
                Some("payment_reference"),
                None,
            ));
        }
    }

    // Validate & price items authoritatively from PostgreSQL inside a transaction
    let txn = state
        .db
        .begin()
        .await
        .map_err(|e| map_db_error(e, "create order transaction", false))?;

    let mut subtotal = 0.0_f64;
    let mut prepared_items = Vec::with_capacity(parsed.items.len());
    for line in parsed.items {
        if line.quantity <= 0 || line.quantity > 1000 {
            let _ = txn.rollback().await;
            return Err(bad_request(
                "Line item quantity must be between 1 and 1000.",
                Some("items"),
            ));
        }
        let product = Products::find_by_id(line.product_id)
            .one(&txn)
            .await
            .map_err(|e| map_db_error(e, "product lookup for order", false))?
            .ok_or_else(|| {
                bad_request("One of the selected products does not exist.", Some("items"))
            })?;
        let unit_price = decimal_to_f64(product.sale_price);
        let line_total = unit_price * f64::from(line.quantity);
        subtotal += line_total;
        prepared_items.push((product, line.quantity, unit_price, line_total));
    }

    if parsed.discount_amount > subtotal + parsed.shipping_fee {
        let _ = txn.rollback().await;
        return Err(bad_request(
            "Discount cannot exceed subtotal plus shipping fee.",
            Some("discount_amount"),
        ));
    }

    let total_amount = (subtotal + parsed.shipping_fee - parsed.discount_amount).max(0.0);
    let now = Utc::now().into();
    let order_id = Uuid::new_v4();
    let is_cod = parsed.gateway == "COD";
    let (order_status, order_pay_status, pay_status) = if parsed.mark_verified && !is_cod {
        ("CONFIRMED", "PAID", "CAPTURED")
    } else if is_cod {
        ("CONFIRMED", "PENDING", "CREATED")
    } else {
        ("PENDING", "PENDING", "CREATED")
    };

    let order_model = orders::ActiveModel {
        id: Set(order_id),
        order_number: Set(generate_order_number()),
        idempotency_key: Set(idemp_key.clone()),
        user_id: Set(user_id),
        order_status: Set(order_status.to_string()),
        payment_status: Set(order_pay_status.to_string()),
        subtotal: Set(parse_decimal(subtotal, "subtotal")?),
        shipping_fee: Set(parse_decimal(parsed.shipping_fee, "shipping_fee")?),
        discount_amount: Set(parse_decimal(parsed.discount_amount, "discount_amount")?),
        total_amount: Set(parse_decimal(total_amount, "total_amount")?),
        shipping_address: Set(parsed
            .shipping_address
            .unwrap_or_else(|| serde_json::json!({}))),
        courier_name: Set(None),
        tracking_number: Set(None),
        tracking_url: Set(None),
        customer_notes: Set(parsed.customer_notes),
        shipped_at: Set(None),
        delivered_at: Set(None),
        created_at: Set(now),
        updated_at: Set(now),
    };

    let inserted_order = match order_model.insert(&txn).await {
        Ok(o) => o,
        Err(err) => {
            let _ = txn.rollback().await;
            // Race-safe recovery: if another concurrent click won the UNIQUE idempotency_key constraint
            if let Some(ref key) = idemp_key {
                if let Ok(Some(winner)) = Orders::find()
                    .filter(orders::Column::IdempotencyKey.eq(key))
                    .one(&state.db)
                    .await
                {
                    let dto = load_order_detail_dto(&state.db, winner).await?;
                    return Ok((
                        StatusCode::OK,
                        Json(OrderMutationResponseDto {
                            success: true,
                            action: "existing",
                            deduplicated: true,
                            message: "Duplicate concurrent click prevented — returned existing order."
                                .to_string(),
                            data: dto,
                        }),
                    ));
                }
            }
            return Err(map_db_error(err, "order creation", false));
        }
    };

    for (product, qty, unit_price, line_total) in prepared_items {
        let item_row = order_items::ActiveModel {
            id: Set(Uuid::new_v4()),
            order_id: Set(order_id),
            product_id: Set(product.id),
            variant_id: Set(None),
            product_name_snapshot: Set(product.pd_name),
            product_image_snapshot: Set(Some(product.pd_image)),
            variant_label_snapshot: Set(None),
            color_hex_snapshot: Set(None),
            sku_snapshot: Set(None),
            quantity: Set(qty),
            unit_price: Set(parse_decimal(unit_price, "unit_price")?),
            total_price: Set(parse_decimal(line_total, "total_price")?),
            created_at: Set(now),
        };
        item_row
            .insert(&txn)
            .await
            .map_err(|e| map_db_error(e, "order item insert", false))?;
    }

    let pay_row = payments::ActiveModel {
        id: Set(Uuid::new_v4()),
        order_id: Set(order_id),
        user_id: Set(user_id),
        gateway: Set(parsed.gateway),
        gateway_order_id: Set(None),
        gateway_payment_id: Set(None),
        gateway_signature: Set(None),
        idempotency_key: Set(idemp_key),
        payment_reference: Set(parsed.payment_reference),
        payment_proof_url: Set(parsed.payment_proof_url),
        verified_by: Set(if parsed.mark_verified && !is_cod {
            Some(admin.id)
        } else {
            None
        }),
        verified_at: Set(if parsed.mark_verified && !is_cod {
            Some(now)
        } else {
            None
        }),
        payment_method: Set(parsed.payment_method),
        amount: Set(parse_decimal(total_amount, "amount")?),
        currency: Set("INR".to_string()),
        status: Set(pay_status.to_string()),
        failure_reason: Set(None),
        raw_webhook_payload: Set(None),
        paid_at: Set(if parsed.mark_verified && !is_cod {
            Some(now)
        } else {
            None
        }),
        created_at: Set(now),
        updated_at: Set(now),
    };
    pay_row
        .insert(&txn)
        .await
        .map_err(|e| map_db_error(e, "payment record insert", false))?;

    // Log admin notification for new order
    let notif = notifications::ActiveModel {
        id: Set(Uuid::new_v4()),
        user_id: Set(Some(user_id)),
        admin_id: Set(Some(admin.id)),
        notification_type: Set("ORDER_PLACED".to_string()),
        title: Set(format!("Manual order #{} created", inserted_order.order_number)),
        message: Set(Some(format!(
            "Total {} • Status: {order_status}",
            format_inr(total_amount, true)
        ))),
        reference_id: Set(Some(order_id)),
        is_read: Set(false),
        read_at: Set(None),
        created_at: Set(now),
    };
    let _ = notif.insert(&txn).await;

    txn.commit()
        .await
        .map_err(|e| map_db_error(e, "order creation commit", false))?;

    let dto = load_order_detail_dto(&state.db, inserted_order).await?;
    Ok((
        StatusCode::CREATED,
        Json(OrderMutationResponseDto {
            success: true,
            action: "created",
            deduplicated: false,
            message: format!("Order #{} created successfully.", dto.order_number),
            data: dto,
        }),
    ))
}

/// POST /api/admin/orders/{id}/verify-payment
/// Race-proof manual UPI / NEFT verification using `SELECT ... FOR UPDATE`.
/// Accepts multipart (optional receipt proof image) OR JSON.
pub async fn verify_order_payment(
    Extension(admin): Extension<super_admins::Model>,
    Path(order_id): Path<Uuid>,
    State(state): State<AppState>,
    request: Request,
) -> Result<Json<OrderMutationResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let content_type = request
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    let mut action = "verify".to_string();
    let mut payment_id: Option<Uuid> = None;
    let mut payment_reference: Option<String> = None;
    let mut payment_proof_url: Option<String> = None;
    let mut failure_reason: Option<String> = None;

    if content_type.contains("multipart/form-data") {
        let mut multipart = Multipart::from_request(request, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid multipart payload: {e}"), None))?;
        while let Some(field) = multipart
            .next_field()
            .await
            .map_err(|e| bad_request(format!("Failed reading field: {e}"), None))?
        {
            let name = field.name().unwrap_or("").to_string();
            let has_file = field
                .file_name()
                .map(|f| !f.trim().is_empty())
                .unwrap_or(false);
            if has_file && name == "payment_proof" {
                let (_, url) = save_catalog_media(field, "payments", false)
                    .await
                    .map_err(|msg| bad_request(msg, Some("payment_proof")))?;
                payment_proof_url = Some(url);
                continue;
            }
            let val = field.text().await.unwrap_or_default().trim().to_string();
            match name.as_str() {
                "action" if !val.is_empty() => action = val.to_ascii_lowercase(),
                "payment_id" if !val.is_empty() => {
                    payment_id = Uuid::parse_str(&val).ok();
                }
                "payment_reference" if !val.is_empty() => payment_reference = Some(val),
                "failure_reason" if !val.is_empty() => failure_reason = Some(val),
                _ => {}
            }
        }
    } else {
        #[derive(Deserialize)]
        struct VerifyJson {
            action: Option<String>,
            payment_id: Option<Uuid>,
            payment_reference: Option<String>,
            failure_reason: Option<String>,
        }
        let Json(dto) = Json::<VerifyJson>::from_request(request, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid JSON payload: {e}"), None))?;
        if let Some(a) = dto.action {
            action = a.trim().to_ascii_lowercase();
        }
        payment_id = dto.payment_id;
        payment_reference = dto.payment_reference.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
        failure_reason = dto.failure_reason.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    }

    if !matches!(action.as_str(), "verify" | "reject") {
        return Err(bad_request("Action must be 'verify' or 'reject'.", Some("action")));
    }

    let txn = state
        .db
        .begin()
        .await
        .map_err(|e| map_db_error(e, "payment verification transaction", false))?;

    let order = Orders::find_by_id(order_id)
        .lock_exclusive()
        .one(&txn)
        .await
        .map_err(|e| map_db_error(e, "order lock lookup", false))?
        .ok_or_else(|| not_found("Order not found."))?;

    let pay_query = if let Some(pid) = payment_id {
        Payments::find_by_id(pid).filter(payments::Column::OrderId.eq(order_id))
    } else {
        Payments::find()
            .filter(payments::Column::OrderId.eq(order_id))
            .order_by_desc(payments::Column::CreatedAt)
    };

    let payment = pay_query
        .lock_exclusive()
        .one(&txn)
        .await
        .map_err(|e| map_db_error(e, "payment lock lookup", false))?
        .ok_or_else(|| not_found("No payment record found for this order."))?;

    // Check duplicate UTR across other payments
    if let Some(ref pref) = payment_reference {
        let dup = Payments::find()
            .filter(payments::Column::PaymentReference.eq(pref))
            .filter(payments::Column::Id.ne(payment.id))
            .one(&txn)
            .await
            .map_err(|e| map_db_error(e, "UTR uniqueness check", false))?;
        if dup.is_some() {
            let _ = txn.rollback().await;
            return Err(conflict(
                format!("UTR / payment reference '{pref}' is already attached to another payment."),
                Some("payment_reference"),
                None,
            ));
        }
    }

    let cur_status = payment.status.to_ascii_uppercase();
    if action == "verify" && matches!(cur_status.as_str(), "CAPTURED" | "PAID") {
        let _ = txn.rollback().await;
        return Err(conflict(
            "This payment is already verified and captured. Duplicate verification blocked.",
            None,
            None,
        ));
    }
    if action == "reject" && cur_status == "FAILED" {
        let _ = txn.rollback().await;
        return Err(conflict(
            "This payment is already marked failed.",
            None,
            None,
        ));
    }

    let now = Utc::now().into();
    let mut pay_active: payments::ActiveModel = payment.into();
    let mut ord_active: orders::ActiveModel = order.clone().into();

    if action == "verify" {
        pay_active.status = Set("CAPTURED".to_string());
        pay_active.paid_at = Set(Some(now));
        pay_active.verified_by = Set(Some(admin.id));
        pay_active.verified_at = Set(Some(now));
        pay_active.failure_reason = Set(None);
        if payment_reference.is_some() {
            pay_active.payment_reference = Set(payment_reference);
        }
        if payment_proof_url.is_some() {
            pay_active.payment_proof_url = Set(payment_proof_url);
        }
        ord_active.payment_status = Set("PAID".to_string());
        if order.order_status.eq_ignore_ascii_case("PENDING") {
            ord_active.order_status = Set("CONFIRMED".to_string());
        }
    } else {
        pay_active.status = Set("FAILED".to_string());
        pay_active.failure_reason = Set(
            failure_reason.or_else(|| Some("Rejected during manual verification.".to_string())),
        );
        ord_active.payment_status = Set("FAILED".to_string());
        let notif = notifications::ActiveModel {
            id: Set(Uuid::new_v4()),
            user_id: Set(Some(order.user_id)),
            admin_id: Set(Some(admin.id)),
            notification_type: Set("PAYMENT_FAILED".to_string()),
            title: Set(format!("Payment rejected for #{}", order.order_number)),
            message: Set(Some("Manual payment verification failed.".to_string())),
            reference_id: Set(Some(order.id)),
            is_read: Set(false),
            read_at: Set(None),
            created_at: Set(now),
        };
        let _ = notif.insert(&txn).await;
    }

    pay_active.updated_at = Set(now);
    ord_active.updated_at = Set(now);

    pay_active
        .update(&txn)
        .await
        .map_err(|e| map_db_error(e, "payment verification update", false))?;
    let updated_order = ord_active
        .update(&txn)
        .await
        .map_err(|e| map_db_error(e, "order payment status update", false))?;

    txn.commit()
        .await
        .map_err(|e| map_db_error(e, "payment verification commit", false))?;

    let dto = load_order_detail_dto(&state.db, updated_order).await?;
    Ok(Json(OrderMutationResponseDto {
        success: true,
        action: "updated",
        deduplicated: false,
        message: if action == "verify" {
            format!("Payment verified and order #{} marked PAID.", dto.order_number)
        } else {
            format!("Payment marked FAILED for order #{}.", dto.order_number)
        },
        data: dto,
    }))
}

/// POST /api/admin/orders/{id}/dispatch
/// Updates courier (India Post, Delhivery, BlueDart, DTDC, Local Pickup), tracking number,
/// auto-generated tracking URL, and order status with `FOR UPDATE` locking and transition checks.
pub async fn dispatch_order(
    Path(order_id): Path<Uuid>,
    State(state): State<AppState>,
    Json(payload): Json<DispatchOrderDto>,
) -> Result<Json<OrderMutationResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let txn = state
        .db
        .begin()
        .await
        .map_err(|e| map_db_error(e, "dispatch transaction", false))?;

    let existing = Orders::find_by_id(order_id)
        .lock_exclusive()
        .one(&txn)
        .await
        .map_err(|e| map_db_error(e, "order lock lookup", false))?
        .ok_or_else(|| not_found("Order not found."))?;

    if let Some(expected_ts) = payload.expected_updated_at {
        if existing.updated_at.to_utc() != expected_ts {
            let _ = txn.rollback().await;
            return Err(conflict(
                "This order was updated elsewhere. Refresh before saving tracking.",
                Some("expected_updated_at"),
                None,
            ));
        }
    }

    let next_status = payload
        .order_status
        .as_deref()
        .map(|s| s.trim().to_ascii_uppercase())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| existing.order_status.clone());

    if let Err(msg) = validate_order_transition(&existing.order_status, &next_status) {
        let _ = txn.rollback().await;
        return Err(conflict(msg, Some("order_status"), None));
    }

    let courier = payload
        .courier_name
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let tracking_num = payload
        .tracking_number
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let auto_url = match (&courier, &tracking_num) {
        (Some(c), Some(n)) => build_tracking_url(c, n),
        _ => None,
    };
    let final_url = payload
        .tracking_url
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or(auto_url);

    let now = Utc::now().into();
    let mut active: orders::ActiveModel = existing.clone().into();
    active.order_status = Set(next_status.clone());
    if courier.is_some() {
        active.courier_name = Set(courier.clone());
    }
    if tracking_num.is_some() {
        active.tracking_number = Set(tracking_num.clone());
    }
    if final_url.is_some() {
        active.tracking_url = Set(final_url);
    }
    if next_status == "SHIPPED" && existing.shipped_at.is_none() {
        active.shipped_at = Set(Some(now));
    }
    if next_status == "DELIVERED" {
        if existing.shipped_at.is_none() {
            active.shipped_at = Set(Some(now));
        }
        if existing.delivered_at.is_none() {
            active.delivered_at = Set(Some(now));
        }
    }
    active.updated_at = Set(now);

    let updated = active
        .update(&txn)
        .await
        .map_err(|e| map_db_error(e, "order dispatch update", false))?;

    if payload.notify_customer.unwrap_or(false)
        && matches!(next_status.as_str(), "SHIPPED" | "DELIVERED")
    {
        let ntype = if next_status == "DELIVERED" {
            "ORDER_DELIVERED"
        } else {
            "ORDER_SHIPPED"
        };
        let notif = notifications::ActiveModel {
            id: Set(Uuid::new_v4()),
            user_id: Set(Some(updated.user_id)),
            admin_id: Set(None),
            notification_type: Set(ntype.to_string()),
            title: Set(format!(
                "Order #{} {}",
                updated.order_number,
                next_status.to_ascii_lowercase()
            )),
            message: Set(Some(format!(
                "Carrier: {} • Tracking: {}",
                courier.unwrap_or_else(|| "Assigned".to_string()),
                tracking_num.unwrap_or_else(|| "Pending".to_string())
            ))),
            reference_id: Set(Some(updated.id)),
            is_read: Set(false),
            read_at: Set(None),
            created_at: Set(now),
        };
        let _ = notif.insert(&txn).await;
    }

    txn.commit()
        .await
        .map_err(|e| map_db_error(e, "dispatch commit", false))?;

    let dto = load_order_detail_dto(&state.db, updated).await?;
    Ok(Json(OrderMutationResponseDto {
        success: true,
        action: "updated",
        deduplicated: false,
        message: format!("Tracking & status updated for #{}.", dto.order_number),
        data: dto,
    }))
}

/// POST /api/admin/orders/bulk-status
pub async fn bulk_update_order_status(
    State(state): State<AppState>,
    Json(payload): Json<BulkOrderStatusDto>,
) -> Result<Json<BulkOrderStatusResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    if payload.ids.is_empty() {
        return Err(bad_request("Select at least one order.", Some("ids")));
    }
    let next_status = payload.order_status.trim().to_ascii_uppercase();
    let now = Utc::now().into();
    let mut updated_count = 0usize;
    let mut skipped = Vec::new();

    for oid in payload.ids {
        let txn = match state.db.begin().await {
            Ok(t) => t,
            Err(_) => continue,
        };
        let Some(existing) = Orders::find_by_id(oid)
            .lock_exclusive()
            .one(&txn)
            .await
            .ok()
            .flatten()
        else {
            let _ = txn.rollback().await;
            continue;
        };

        if let Err(reason) = validate_order_transition(&existing.order_status, &next_status) {
            let _ = txn.rollback().await;
            skipped.push(BulkOrderSkippedDto {
                id: oid,
                order_number: existing.order_number,
                reason,
            });
            continue;
        }

        let mut active: orders::ActiveModel = existing.clone().into();
        active.order_status = Set(next_status.clone());
        if let Some(ref c) = payload.courier_name {
            if !c.trim().is_empty() && existing.courier_name.is_none() {
                active.courier_name = Set(Some(c.trim().to_string()));
            }
        }
        if next_status == "SHIPPED" && existing.shipped_at.is_none() {
            active.shipped_at = Set(Some(now));
        }
        if next_status == "DELIVERED" && existing.delivered_at.is_none() {
            active.delivered_at = Set(Some(now));
        }
        active.updated_at = Set(now);

        if active.update(&txn).await.is_ok() && txn.commit().await.is_ok() {
            updated_count += 1;
        }
    }

    let message = if skipped.is_empty() {
        format!("Updated {updated_count} order(s) to {next_status}.")
    } else {
        format!(
            "Updated {updated_count} order(s); skipped {} due to state rules.",
            skipped.len()
        )
    };

    Ok(Json(BulkOrderStatusResponseDto {
        success: true,
        updated_count,
        skipped,
        message,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_india_post_and_courier_urls() {
        assert_eq!(
            build_tracking_url("India Post (Speed Post)", "EE482910384IN"),
            Some("https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx?id=EE482910384IN".to_string())
        );
        assert_eq!(
            build_tracking_url("Delhivery Surface", "DLV884120419"),
            Some("https://www.delhivery.com/track/package/DLV884120419".to_string())
        );
        assert_eq!(build_tracking_url("Local Boutique Pickup", "PICKUP-1"), None);
    }

    #[test]
    fn enforces_order_state_transitions() {
        assert!(validate_order_transition("PENDING", "CONFIRMED").is_ok());
        assert!(validate_order_transition("CONFIRMED", "SHIPPED").is_ok());
        assert!(validate_order_transition("SHIPPED", "DELIVERED").is_ok());
        assert!(validate_order_transition("DELIVERED", "PENDING").is_err());
        assert!(validate_order_transition("CANCELLED", "SHIPPED").is_err());
    }

    #[test]
    fn escapes_csv_formula_injection() {
        assert_eq!(csv_escape("=SUM(A1:A2)"), "\"'=SUM(A1:A2)\"");
        assert_eq!(csv_escape("Ananya \"A\""), "\"Ananya \"\"A\"\"\"");
    }
}
