use axum::{
    extract::{Extension, Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::{Duration, Utc};
use sea_orm::prelude::Decimal;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, QueryOrder, Set,
};
use std::collections::{BTreeSet, HashMap};
use tower_sessions::Session;
use tracing::error;
use uuid::Uuid;

use crate::{
    dtos::admin_dashboard::{
        ChangeAdminPasswordDto, DashboardCardDto, DashboardEnquiryDto, DashboardOrderDto,
        DashboardPaymentDto, DashboardQuery, DashboardResponseDto, DashboardReviewDto,
        EnquiriesSectionDto, EssentialAlertDto, GatewayBreakdownDto, KpiDisplayValue,
        ModerateReviewDto, NotificationItemDto, NotificationsQuery, NotificationsResponseDto,
        PaymentsSummaryDto, ReviewsSectionDto, SimpleActionResponse, StockDetailsDto,
        StockVariantItemDto, UpdateEnquiryStatusDto,
    },
    entities::{
        enquiries, notifications, orders, payments,
        prelude::{
            Enquiries, Notifications, OrderItems, Orders, Payments, ProductVariants, Products,
            Reviews, Users,
        },
        product_variants, reviews, super_admins,
    },
    handlers::{middleware::SESSION_SUPER_ADMIN_VERSION_KEY, users::AppState},
    utils::auth_utils::{hash_password, verify_password},
};

const DEFAULT_LOW_STOCK_THRESHOLD: i32 = 5;
const DEFAULT_LIMIT: u64 = 10;

/// Formats a decimal amount in Indian numbering system (`₹4,82,940` or `₹6,450.00`).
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
        let bytes = rest.as_bytes();
        let mut end = bytes.len();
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

fn decimal_to_f64(value: Decimal) -> f64 {
    value.to_string().parse::<f64>().unwrap_or(0.0)
}

fn round_one_decimal(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

fn gateway_display_label(gateway: &str) -> String {
    match gateway.trim().to_ascii_uppercase().as_str() {
        "RAZORPAY" => "Razorpay".to_string(),
        "CASHFREE" => "Cashfree".to_string(),
        "STRIPE" => "Stripe".to_string(),
        "COD" => "Cash on Delivery (COD)".to_string(),
        "MANUAL" => "Manual / Bank UPI".to_string(),
        other => other.to_string(),
    }
}

fn payment_method_display_label(method: &str) -> String {
    match method.trim().to_ascii_lowercase().as_str() {
        "upi" => "UPI".to_string(),
        "card" => "Card".to_string(),
        "netbanking" => "Netbanking".to_string(),
        "wallet" => "Wallet".to_string(),
        "cod" => "COD".to_string(),
        other => other.to_ascii_uppercase(),
    }
}

fn notification_category(notification_type: &str) -> &'static str {
    let upper = notification_type.to_ascii_uppercase();
    if upper.contains("PAYMENT") {
        "payments"
    } else if upper.contains("ENQUIRY") {
        "enquiries"
    } else if upper.contains("ORDER") {
        "orders"
    } else {
        "general"
    }
}

fn json_string_field(val: &serde_json::Value, key: &str) -> Option<String> {
    val.get(key)
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
}

/// GET /api/admin/dashboard
/// Calculates all KPI cards, revenue growth, capture rates, recent orders, stock alerts,
/// payment gateway breakdown, reviews, and enquiries directly from PostgreSQL on the backend.
pub async fn get_dashboard(
    Extension(admin): Extension<super_admins::Model>,
    Query(query): Query<DashboardQuery>,
    State(state): State<AppState>,
) -> Result<Json<DashboardResponseDto>, (StatusCode, Json<SimpleActionResponse>)> {
    let low_stock_threshold = query
        .low_stock_threshold
        .unwrap_or(DEFAULT_LOW_STOCK_THRESHOLD)
        .clamp(1, 500);
    let item_limit = query.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, 50);

    let now = Utc::now();
    let thirty_days_ago = now - Duration::days(30);
    let sixty_days_ago = now - Duration::days(60);

    let map_db_err = |context: &str, err: sea_orm::DbErr| {
        error!("{context}: {err}");
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(SimpleActionResponse {
                success: false,
                message: format!("Database error while loading dashboard ({context})."),
            }),
        )
    };

    // Load core operational records concurrently or sequentially with clean queries
    let all_orders = Orders::find()
        .order_by_desc(orders::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_err("orders", e))?;

    let all_payments = Payments::find()
        .order_by_desc(payments::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_err("payments", e))?;

    let all_products = Products::find()
        .all(&state.db)
        .await
        .map_err(|e| map_db_err("products", e))?;

    let all_variants = ProductVariants::find()
        .all(&state.db)
        .await
        .map_err(|e| map_db_err("product_variants", e))?;

    let all_reviews = Reviews::find()
        .order_by_desc(reviews::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_err("reviews", e))?;

    let all_enquiries = Enquiries::find()
        .order_by_desc(enquiries::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_err("enquiries", e))?;

    let all_users = Users::find()
        .all(&state.db)
        .await
        .map_err(|e| map_db_err("users", e))?;

    let all_order_items = OrderItems::find()
        .all(&state.db)
        .await
        .map_err(|e| map_db_err("order_items", e))?;

    let admin_notifications = Notifications::find()
        .filter(
            notifications::Column::AdminId
                .eq(admin.id)
                .or(notifications::Column::AdminId
                    .is_null()
                    .and(notifications::Column::UserId.is_null())),
        )
        .filter(notifications::Column::IsRead.eq(false))
        .all(&state.db)
        .await
        .map_err(|e| map_db_err("notifications", e))?;

    // Lookup maps
    let user_map: HashMap<Uuid, (String, String)> = all_users
        .into_iter()
        .map(|u| (u.id, (u.username, u.email)))
        .collect();

    let product_map: HashMap<Uuid, (String, String)> = all_products
        .iter()
        .map(|p| (p.id, (p.pd_name.clone(), p.pd_image.clone())))
        .collect();

    let order_number_map: HashMap<Uuid, String> = all_orders
        .iter()
        .map(|o| (o.id, o.order_number.clone()))
        .collect();

    let mut order_item_counts: HashMap<Uuid, i64> = HashMap::new();
    for item in &all_order_items {
        let entry = order_item_counts.entry(item.order_id).or_insert(0);
        *entry = entry.saturating_add(i64::from(item.quantity));
    }

    // Latest payment per order (payments are sorted newest first)
    let mut latest_payment_by_order: HashMap<Uuid, &payments::Model> = HashMap::new();
    for pay in &all_payments {
        latest_payment_by_order.entry(pay.order_id).or_insert(pay);
    }

    // --- 1. Payments & Captured Revenue (30d vs previous 30d) ---
    let mut captured_amount_30d = 0.0_f64;
    let mut captured_amount_prev_30d = 0.0_f64;
    let mut total_payments_30d = 0_i64;
    let mut captured_count_30d = 0_i64;
    let mut failed_count_30d = 0_i64;
    let mut pending_count_30d = 0_i64;
    let mut attempt_count_30d = 0_i64;
    let mut method_set: BTreeSet<String> = BTreeSet::new();
    let mut gateway_stats: HashMap<String, (i64, f64)> = HashMap::new();

    for pay in &all_payments {
        let ts = pay.paid_at.unwrap_or(pay.created_at).to_utc();
        let status = pay.status.trim().to_ascii_uppercase();
        let amount = decimal_to_f64(pay.amount);

        if ts >= thirty_days_ago {
            total_payments_30d = total_payments_30d.saturating_add(1);
            let gw = pay.gateway.trim().to_ascii_uppercase();
            let entry = gateway_stats.entry(gw.clone()).or_insert((0, 0.0));
            entry.0 = entry.0.saturating_add(1);

            match status.as_str() {
                "CAPTURED" | "PAID" => {
                    captured_count_30d = captured_count_30d.saturating_add(1);
                    attempt_count_30d = attempt_count_30d.saturating_add(1);
                    captured_amount_30d += amount;
                    entry.1 += amount;

                    if matches!(gw.as_str(), "RAZORPAY" | "CASHFREE" | "STRIPE" | "MANUAL") {
                        method_set.insert(gateway_display_label(&gw));
                    }
                    let method_label = payment_method_display_label(&pay.payment_method);
                    if method_label == "UPI" {
                        method_set.insert(method_label);
                    }
                }
                "FAILED" => {
                    failed_count_30d = failed_count_30d.saturating_add(1);
                    attempt_count_30d = attempt_count_30d.saturating_add(1);
                }
                "CREATED" | "AUTHORIZED" | "PENDING" => {
                    pending_count_30d = pending_count_30d.saturating_add(1);
                }
                _ => {}
            }
        } else if ts >= sixty_days_ago && matches!(status.as_str(), "CAPTURED" | "PAID") {
            captured_amount_prev_30d += amount;
        }
    }

    let growth_percentage = if captured_amount_prev_30d > 0.0 {
        round_one_decimal(
            ((captured_amount_30d - captured_amount_prev_30d) / captured_amount_prev_30d) * 100.0,
        )
    } else {
        0.0
    };

    let capture_rate_percentage = if attempt_count_30d > 0 {
        round_one_decimal((captured_count_30d as f64 / attempt_count_30d as f64) * 100.0)
    } else {
        0.0
    };

    let payment_methods: Vec<String> = method_set.into_iter().collect();
    let methods_label = if payment_methods.is_empty() {
        "Payment".to_string()
    } else {
        payment_methods.join("/")
    };

    let revenue_subtitle = if total_payments_30d == 0 {
        "No captured payments in the last 30 days".to_string()
    } else {
        let sign = if growth_percentage > 0.0 { "+" } else { "" };
        format!("{sign}{growth_percentage:.1}% • {capture_rate_percentage:.1}% {methods_label} capture")
    };

    let revenue_tone = if total_payments_30d == 0 {
        "neutral"
    } else if growth_percentage >= 0.0 && capture_rate_percentage >= 90.0 {
        "positive"
    } else {
        "warning"
    };

    let mut gateways: Vec<GatewayBreakdownDto> = gateway_stats
        .into_iter()
        .map(|(gw, (count, amt))| {
            let share = if total_payments_30d > 0 {
                round_one_decimal((count as f64 / total_payments_30d as f64) * 100.0)
            } else {
                0.0
            };
            GatewayBreakdownDto {
                label: gateway_display_label(&gw),
                gateway: gw,
                count,
                captured_amount: round_one_decimal(amt * 10.0) / 10.0,
                captured_amount_display: format_inr(amt, false),
                share_percentage: share,
            }
        })
        .collect();
    gateways.sort_by(|a, b| {
        b.share_percentage
            .total_cmp(&a.share_percentage)
            .then_with(|| a.gateway.cmp(&b.gateway))
    });

    // --- 2. Orders Counts & Recent Orders ---
    let mut pending_orders = 0_i64;
    let mut ready_to_ship_orders = 0_i64;
    let mut shipped_orders = 0_i64;
    let mut delivered_orders = 0_i64;
    let mut cancelled_orders = 0_i64;

    for ord in &all_orders {
        match ord.order_status.trim().to_ascii_uppercase().as_str() {
            "PENDING" => pending_orders = pending_orders.saturating_add(1),
            "CONFIRMED" | "PROCESSING" | "READY_TO_SHIP" => {
                ready_to_ship_orders = ready_to_ship_orders.saturating_add(1)
            }
            "SHIPPED" | "IN_TRANSIT" => shipped_orders = shipped_orders.saturating_add(1),
            "DELIVERED" => delivered_orders = delivered_orders.saturating_add(1),
            "CANCELLED" | "REFUNDED" => cancelled_orders = cancelled_orders.saturating_add(1),
            _ => {}
        }
    }

    let active_orders = pending_orders
        .saturating_add(ready_to_ship_orders)
        .saturating_add(shipped_orders);

    let recent_orders: Vec<DashboardOrderDto> = all_orders
        .iter()
        .take(item_limit as usize)
        .map(|ord| {
            let (customer_name, customer_email) = user_map
                .get(&ord.user_id)
                .cloned()
                .unwrap_or_else(|| ("Customer".to_string(), String::new()));
            let shipping_city = json_string_field(&ord.shipping_address, "city");
            let shipping_state = json_string_field(&ord.shipping_address, "state");
            let pay_opt = latest_payment_by_order.get(&ord.id).copied();
            let total_f64 = decimal_to_f64(ord.total_amount);

            DashboardOrderDto {
                id: ord.id,
                order_number: ord.order_number.clone(),
                created_at: ord.created_at.to_utc(),
                customer_name,
                customer_email,
                shipping_city,
                shipping_state,
                item_count: *order_item_counts.get(&ord.id).unwrap_or(&0),
                gateway: pay_opt.map(|p| p.gateway.clone()),
                payment_method: pay_opt.map(|p| p.payment_method.to_ascii_uppercase()),
                payment_status: pay_opt
                    .map(|p| p.status.clone())
                    .unwrap_or_else(|| ord.payment_status.clone()),
                order_status: ord.order_status.clone(),
                total_amount: total_f64,
                total_display: format_inr(total_f64, true),
            }
        })
        .collect();

    // --- 3. Catalog & Stock Details ---
    let total_products = all_products.len() as i64;
    let total_variants = all_variants.len() as i64;
    let mut in_stock_count = 0_i64;
    let mut low_stock_count = 0_i64;
    let mut out_of_stock_count = 0_i64;
    let mut low_stock_variants: Vec<StockVariantItemDto> = Vec::new();

    for var in &all_variants {
        if var.stock_quantity <= 0 {
            out_of_stock_count = out_of_stock_count.saturating_add(1);
            low_stock_count = low_stock_count.saturating_add(1);
        } else if var.stock_quantity <= low_stock_threshold {
            low_stock_count = low_stock_count.saturating_add(1);
        } else {
            in_stock_count = in_stock_count.saturating_add(1);
        }

        if var.stock_quantity <= low_stock_threshold {
            let (product_name, product_image) = product_map
                .get(&var.product_id)
                .cloned()
                .unwrap_or_else(|| ("Product".to_string(), String::new()));
            let severity = if var.stock_quantity <= 0 {
                "OUT_OF_STOCK"
            } else if var.stock_quantity <= 2 {
                "CRITICAL"
            } else {
                "LOW"
            };

            low_stock_variants.push(StockVariantItemDto {
                id: var.id,
                product_id: var.product_id,
                product_name,
                product_image,
                sku: var.sku.clone(),
                color_name: var.color_name.clone(),
                color_hex: var.color_hex.clone(),
                cut_length_label: var.cut_length_label.clone(),
                stock_quantity: var.stock_quantity,
                severity,
            });
        }
    }
    low_stock_variants.sort_by_key(|v| (v.stock_quantity, v.sku.clone()));
    low_stock_variants.truncate(item_limit as usize);

    // --- 4. Reviews & Enquiries ---
    let pending_reviews_count = all_reviews.iter().filter(|r| !r.is_approved).count() as i64;
    let approved_reviews_count = all_reviews.iter().filter(|r| r.is_approved).count() as i64;

    let mut review_items: Vec<&reviews::Model> = all_reviews.iter().filter(|r| !r.is_approved).collect();
    if review_items.is_empty() {
        review_items = all_reviews.iter().collect();
    }
    let reviews_dto_items: Vec<DashboardReviewDto> = review_items
        .into_iter()
        .take(item_limit as usize)
        .map(|rev| {
            let product_name = product_map
                .get(&rev.product_id)
                .map(|(n, _)| n.clone())
                .unwrap_or_else(|| "Product".to_string());
            let customer_name = user_map
                .get(&rev.user_id)
                .map(|(n, _)| n.clone())
                .unwrap_or_else(|| "Customer".to_string());

            DashboardReviewDto {
                id: rev.id,
                product_id: rev.product_id,
                product_name,
                customer_name,
                rating: rev.rating,
                comment: rev.comment.clone(),
                is_verified_purchase: rev.is_verified_purchase,
                is_approved: rev.is_approved,
                created_at: rev.created_at.to_utc(),
            }
        })
        .collect();

    let mut open_enquiries = 0_i64;
    let mut replied_enquiries = 0_i64;
    let mut closed_enquiries = 0_i64;
    for enq in &all_enquiries {
        match enq.status.trim().to_ascii_uppercase().as_str() {
            "OPEN" => open_enquiries = open_enquiries.saturating_add(1),
            "REPLIED" => replied_enquiries = replied_enquiries.saturating_add(1),
            "CLOSED" => closed_enquiries = closed_enquiries.saturating_add(1),
            _ => {}
        }
    }

    let mut enquiry_items: Vec<&enquiries::Model> = all_enquiries
        .iter()
        .filter(|e| e.status.eq_ignore_ascii_case("OPEN"))
        .collect();
    if enquiry_items.is_empty() {
        enquiry_items = all_enquiries.iter().collect();
    }
    let enquiries_dto_items: Vec<DashboardEnquiryDto> = enquiry_items
        .into_iter()
        .take(item_limit as usize)
        .map(|enq| DashboardEnquiryDto {
            id: enq.id,
            product_id: enq.product_id,
            enquiry_type: enq.enquiry_type.clone(),
            name: enq.name.clone(),
            email: enq.email.clone(),
            phone: enq.phone.clone(),
            subject: enq.subject.clone(),
            message: enq.message.clone(),
            status: enq.status.clone(),
            created_at: enq.created_at.to_utc(),
        })
        .collect();

    let moderation_open = pending_reviews_count.saturating_add(open_enquiries);

    // Recent payments list
    let recent_payments: Vec<DashboardPaymentDto> = all_payments
        .iter()
        .take(item_limit as usize)
        .map(|pay| {
            let amt = decimal_to_f64(pay.amount);
            let order_number = order_number_map
                .get(&pay.order_id)
                .cloned()
                .unwrap_or_else(|| "—".to_string());
            let customer_name = user_map
                .get(&pay.user_id)
                .map(|(n, _)| n.clone())
                .unwrap_or_else(|| "Customer".to_string());
            DashboardPaymentDto {
                id: pay.id,
                order_id: pay.order_id,
                order_number,
                customer_name,
                gateway: pay.gateway.clone(),
                payment_method: pay.payment_method.clone(),
                amount: amt,
                amount_display: format_inr(amt, true),
                currency: pay.currency.clone(),
                status: pay.status.clone(),
                failure_reason: pay.failure_reason.clone(),
                paid_at: pay.paid_at.map(|d| d.to_utc()),
                created_at: pay.created_at.to_utc(),
            }
        })
        .collect();

    // --- 5. Assemble the exact 4 KPI Cards ---
    let dashboard_cards = vec![
        DashboardCardDto {
            key: "captured_revenue_30d",
            title: "Captured Revenue (30d)",
            value: KpiDisplayValue::Text(format_inr(captured_amount_30d, false)),
            amount: Some(captured_amount_30d.round()),
            currency: Some("INR"),
            count: None,
            subtitle: revenue_subtitle,
            tone: revenue_tone,
            metrics: serde_json::json!({
                "growth_percentage": growth_percentage,
                "previous_period_amount": captured_amount_prev_30d.round(),
                "capture_rate_percentage": capture_rate_percentage,
                "payment_methods": payment_methods,
            }),
        },
        DashboardCardDto {
            key: "active_orders",
            title: "Active Orders",
            value: KpiDisplayValue::Number(active_orders),
            amount: None,
            currency: None,
            count: Some(active_orders),
            subtitle: format!("{pending_orders} pending • {ready_to_ship_orders} ready to ship"),
            tone: if pending_orders > 0 { "warning" } else { "neutral" },
            metrics: serde_json::json!({
                "pending": pending_orders,
                "ready_to_ship": ready_to_ship_orders,
                "shipped": shipped_orders,
                "delivered": delivered_orders,
                "cancelled": cancelled_orders,
            }),
        },
        DashboardCardDto {
            key: "catalog_variants",
            title: "Catalog & Variants",
            value: KpiDisplayValue::Text(format!("{total_variants} SKUs")),
            amount: None,
            currency: None,
            count: Some(total_variants),
            subtitle: format!("{low_stock_count} cut-length variants low stock"),
            tone: if out_of_stock_count > 0 {
                "error"
            } else if low_stock_count > 0 {
                "warning"
            } else {
                "neutral"
            },
            metrics: serde_json::json!({
                "total_products": total_products,
                "total_variants": total_variants,
                "low_stock_variants": low_stock_count,
                "out_of_stock_variants": out_of_stock_count,
            }),
        },
        DashboardCardDto {
            key: "moderation_queue",
            title: "Moderation Queue",
            value: KpiDisplayValue::Text(format!("{moderation_open} Open")),
            amount: None,
            currency: None,
            count: Some(moderation_open),
            subtitle: format!(
                "{pending_reviews_count} reviews awaiting approval • {open_enquiries} enquiries"
            ),
            tone: if moderation_open > 0 { "warning" } else { "positive" },
            metrics: serde_json::json!({
                "reviews_awaiting_approval": pending_reviews_count,
                "enquiries": open_enquiries,
            }),
        },
    ];

    Ok(Json(DashboardResponseDto {
        dashboard_cards,
        recent_orders,
        stock_details: StockDetailsDto {
            low_stock_threshold,
            total_products,
            total_variants,
            in_stock_count,
            low_stock_count,
            out_of_stock_count,
            low_stock_variants,
        },
        payments_summary: PaymentsSummaryDto {
            total_payments_30d,
            captured_count_30d,
            failed_count_30d,
            pending_count_30d,
            capture_rate_percentage,
            captured_amount_30d: captured_amount_30d.round(),
            captured_amount_display: format_inr(captured_amount_30d, false),
            gateways,
            recent_payments,
        },
        reviews: ReviewsSectionDto {
            pending_count: pending_reviews_count,
            approved_count: approved_reviews_count,
            total_count: all_reviews.len() as i64,
            items: reviews_dto_items,
        },
        enquiries: EnquiriesSectionDto {
            open_count: open_enquiries,
            replied_count: replied_enquiries,
            closed_count: closed_enquiries,
            total_count: all_enquiries.len() as i64,
            items: enquiries_dto_items,
        },
        unread_notifications_count: admin_notifications.len() as i64,
        generated_at: now,
    }))
}

/// GET /api/admin/notifications
/// Returns persisted admin `notifications` plus live DB-derived essential operational alerts.
pub async fn get_admin_notifications(
    Extension(admin): Extension<super_admins::Model>,
    Query(query): Query<NotificationsQuery>,
    State(state): State<AppState>,
) -> Result<Json<NotificationsResponseDto>, (StatusCode, Json<SimpleActionResponse>)> {
    let filter = query
        .filter
        .unwrap_or_else(|| "all".to_string())
        .trim()
        .to_ascii_lowercase();
    let limit = query.limit.unwrap_or(25).clamp(1, 100);

    let rows = Notifications::find()
        .filter(
            notifications::Column::AdminId
                .eq(admin.id)
                .or(notifications::Column::AdminId
                    .is_null()
                    .and(notifications::Column::UserId.is_null())),
        )
        .order_by_desc(notifications::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| {
            error!("failed to load admin notifications: {e}");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(SimpleActionResponse {
                    success: false,
                    message: "Failed to load notifications.".to_string(),
                }),
            )
        })?;

    let unread_count = rows.iter().filter(|n| !n.is_read).count() as i64;

    let items: Vec<NotificationItemDto> = rows
        .into_iter()
        .filter(|n| match filter.as_str() {
            "unread" => !n.is_read,
            "orders" => notification_category(&n.notification_type) == "orders",
            "payments" => notification_category(&n.notification_type) == "payments",
            "enquiries" => notification_category(&n.notification_type) == "enquiries",
            _ => true,
        })
        .take(limit as usize)
        .map(|n| NotificationItemDto {
            id: n.id,
            category: notification_category(&n.notification_type),
            notification_type: n.notification_type,
            title: n.title,
            message: n.message,
            reference_id: n.reference_id,
            is_read: n.is_read,
            read_at: n.read_at.map(|d| d.to_utc()),
            created_at: n.created_at.to_utc(),
        })
        .collect();

    // Derive live essential alerts directly from operational tables
    let mut essential_alerts: Vec<EssentialAlertDto> = Vec::new();

    if let Ok(failed_pays) = Payments::find()
        .filter(payments::Column::Status.eq("FAILED"))
        .all(&state.db)
        .await
    {
        if !failed_pays.is_empty() {
            essential_alerts.push(EssentialAlertDto {
                key: "failed_payments",
                severity: "error",
                title: format!("{} failed payment(s)", failed_pays.len()),
                message: "Review failed Razorpay/UPI/Card captures in Orders & Payments.".to_string(),
                count: failed_pays.len() as i64,
                link: "/orders",
            });
        }
    }

    if let Ok(pending_orders) = Orders::find()
        .filter(orders::Column::OrderStatus.eq("PENDING"))
        .all(&state.db)
        .await
    {
        if !pending_orders.is_empty() {
            essential_alerts.push(EssentialAlertDto {
                key: "pending_orders",
                severity: "warning",
                title: format!("{} pending order(s) awaiting confirmation", pending_orders.len()),
                message: "Verify payment and move confirmed orders to dispatch.".to_string(),
                count: pending_orders.len() as i64,
                link: "/orders",
            });
        }
    }

    if let Ok(low_vars) = ProductVariants::find()
        .filter(product_variants::Column::StockQuantity.lte(DEFAULT_LOW_STOCK_THRESHOLD))
        .all(&state.db)
        .await
    {
        if !low_vars.is_empty() {
            let oos = low_vars.iter().filter(|v| v.stock_quantity <= 0).count();
            essential_alerts.push(EssentialAlertDto {
                key: "low_stock",
                severity: if oos > 0 { "error" } else { "warning" },
                title: format!("{} SKU(s) low stock ({oos} out of stock)", low_vars.len()),
                message: "Restock cut-length fabric variants before orders are blocked.".to_string(),
                count: low_vars.len() as i64,
                link: "/products",
            });
        }
    }

    if let Ok(pending_revs) = Reviews::find()
        .filter(reviews::Column::IsApproved.eq(false))
        .all(&state.db)
        .await
    {
        if !pending_revs.is_empty() {
            essential_alerts.push(EssentialAlertDto {
                key: "pending_reviews",
                severity: "info",
                title: format!("{} review(s) awaiting moderation", pending_revs.len()),
                message: "Approve verified buyer feedback or reject spam reviews.".to_string(),
                count: pending_revs.len() as i64,
                link: "/reviews",
            });
        }
    }

    if let Ok(open_enqs) = Enquiries::find()
        .filter(enquiries::Column::Status.eq("OPEN"))
        .all(&state.db)
        .await
    {
        if !open_enqs.is_empty() {
            essential_alerts.push(EssentialAlertDto {
                key: "open_enquiries",
                severity: "info",
                title: format!("{} open customer enquiry(ies)", open_enqs.len()),
                message: "Reply to bulk fabric and product questions.".to_string(),
                count: open_enqs.len() as i64,
                link: "/reviews",
            });
        }
    }

    let essential_alerts_count = essential_alerts.len() as i64;

    Ok(Json(NotificationsResponseDto {
        success: true,
        unread_count,
        essential_alerts_count,
        essential_alerts,
        items,
    }))
}

/// POST /api/admin/notifications/{id}/read
pub async fn mark_notification_read(
    Extension(admin): Extension<super_admins::Model>,
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
) -> (StatusCode, Json<SimpleActionResponse>) {
    let existing = match Notifications::find_by_id(id).one(&state.db).await {
        Ok(Some(n)) => n,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(SimpleActionResponse {
                    success: false,
                    message: "Notification not found.".to_string(),
                }),
            );
        }
        Err(err) => {
            error!("error finding notification {id}: {err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(SimpleActionResponse {
                    success: false,
                    message: "Database error.".to_string(),
                }),
            );
        }
    };

    // Ensure admin can only mutate their own or broadcast admin notifications
    if existing.admin_id.is_some() && existing.admin_id != Some(admin.id) {
        return (
            StatusCode::FORBIDDEN,
            Json(SimpleActionResponse {
                success: false,
                message: "Not authorized to update this notification.".to_string(),
            }),
        );
    }

    let now = Utc::now().into();
    let mut active: notifications::ActiveModel = existing.into();
    active.is_read = Set(true);
    active.read_at = Set(Some(now));

    match active.update(&state.db).await {
        Ok(_) => (
            StatusCode::OK,
            Json(SimpleActionResponse {
                success: true,
                message: "Notification marked as read.".to_string(),
            }),
        ),
        Err(err) => {
            error!("failed to mark notification {id} read: {err}");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(SimpleActionResponse {
                    success: false,
                    message: "Failed to update notification.".to_string(),
                }),
            )
        }
    }
}

/// POST /api/admin/notifications/read-all
pub async fn mark_all_notifications_read(
    Extension(admin): Extension<super_admins::Model>,
    State(state): State<AppState>,
) -> (StatusCode, Json<SimpleActionResponse>) {
    use sea_orm::sea_query::Expr;
    let now = Utc::now();

    let result = Notifications::update_many()
        .col_expr(notifications::Column::IsRead, Expr::value(true))
        .col_expr(notifications::Column::ReadAt, Expr::value(Some(now)))
        .filter(
            notifications::Column::AdminId
                .eq(admin.id)
                .or(notifications::Column::AdminId
                    .is_null()
                    .and(notifications::Column::UserId.is_null())),
        )
        .filter(notifications::Column::IsRead.eq(false))
        .exec(&state.db)
        .await;

    match result {
        Ok(res) => (
            StatusCode::OK,
            Json(SimpleActionResponse {
                success: true,
                message: format!("Marked {} notification(s) as read.", res.rows_affected),
            }),
        ),
        Err(err) => {
            error!("failed to mark all notifications read: {err}");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(SimpleActionResponse {
                    success: false,
                    message: "Database error updating notifications.".to_string(),
                }),
            )
        }
    }
}

/// POST /api/admin/reviews/{id}/moderate
/// Quick moderation endpoint for approving or rejecting a review directly from Overview Dashboard.
pub async fn moderate_review(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
    Json(payload): Json<ModerateReviewDto>,
) -> (StatusCode, Json<SimpleActionResponse>) {
    let existing = match Reviews::find_by_id(id).one(&state.db).await {
        Ok(Some(r)) => r,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(SimpleActionResponse {
                    success: false,
                    message: "Review not found.".to_string(),
                }),
            );
        }
        Err(err) => {
            error!("failed to find review {id}: {err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(SimpleActionResponse {
                    success: false,
                    message: "Database error.".to_string(),
                }),
            );
        }
    };

    match payload.action.trim().to_ascii_lowercase().as_str() {
        "approve" => {
            let mut active: reviews::ActiveModel = existing.into();
            active.is_approved = Set(true);
            active.updated_at = Set(Utc::now().into());
            match active.update(&state.db).await {
                Ok(_) => (
                    StatusCode::OK,
                    Json(SimpleActionResponse {
                        success: true,
                        message: "Review approved and published.".to_string(),
                    }),
                ),
                Err(err) => {
                    error!("failed to approve review {id}: {err}");
                    (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        Json(SimpleActionResponse {
                            success: false,
                            message: "Failed to approve review.".to_string(),
                        }),
                    )
                }
            }
        }
        "reject" => match Reviews::delete_by_id(id).exec(&state.db).await {
            Ok(_) => (
                StatusCode::OK,
                Json(SimpleActionResponse {
                    success: true,
                    message: "Review rejected and removed.".to_string(),
                }),
            ),
            Err(err) => {
                error!("failed to reject review {id}: {err}");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(SimpleActionResponse {
                        success: false,
                        message: "Failed to reject review.".to_string(),
                    }),
                )
            }
        },
        _ => (
            StatusCode::BAD_REQUEST,
            Json(SimpleActionResponse {
                success: false,
                message: "Action must be 'approve' or 'reject'.".to_string(),
            }),
        ),
    }
}

/// POST /api/admin/enquiries/{id}/status
/// Updates enquiry status (`OPEN` | `REPLIED` | `CLOSED`) and optional reply directly from Dashboard.
pub async fn update_enquiry_status(
    Extension(admin): Extension<super_admins::Model>,
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
    Json(payload): Json<UpdateEnquiryStatusDto>,
) -> (StatusCode, Json<SimpleActionResponse>) {
    let status = payload.status.trim().to_ascii_uppercase();
    if !matches!(status.as_str(), "OPEN" | "REPLIED" | "CLOSED") {
        return (
            StatusCode::BAD_REQUEST,
            Json(SimpleActionResponse {
                success: false,
                message: "Status must be OPEN, REPLIED, or CLOSED.".to_string(),
            }),
        );
    }

    let existing = match Enquiries::find_by_id(id).one(&state.db).await {
        Ok(Some(e)) => e,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(SimpleActionResponse {
                    success: false,
                    message: "Enquiry not found.".to_string(),
                }),
            );
        }
        Err(err) => {
            error!("failed to load enquiry {id}: {err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(SimpleActionResponse {
                    success: false,
                    message: "Database error.".to_string(),
                }),
            );
        }
    };

    let now = Utc::now().into();
    let mut active: enquiries::ActiveModel = existing.into();
    active.status = Set(status.clone());
    if let Some(reply) = payload.admin_reply.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
        active.admin_reply = Set(Some(reply));
        active.replied_by = Set(Some(admin.id));
        active.replied_at = Set(Some(now));
    }
    active.updated_at = Set(now);

    match active.update(&state.db).await {
        Ok(_) => (
            StatusCode::OK,
            Json(SimpleActionResponse {
                success: true,
                message: format!("Enquiry updated to {status}."),
            }),
        ),
        Err(err) => {
            error!("failed to update enquiry {id}: {err}");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(SimpleActionResponse {
                    success: false,
                    message: "Failed to update enquiry.".to_string(),
                }),
            )
        }
    }
}

/// POST /api/admin/auth/change-password
/// Changes the currently signed-in super admin's password, bumps `session_version`
/// to revoke other devices, and updates this session's version so the admin stays logged in.
pub async fn change_admin_password(
    session: Session,
    Extension(admin): Extension<super_admins::Model>,
    State(state): State<AppState>,
    Json(payload): Json<ChangeAdminPasswordDto>,
) -> (StatusCode, Json<SimpleActionResponse>) {
    if payload.new_password.len() < 8 || payload.new_password.len() > 128 {
        return (
            StatusCode::BAD_REQUEST,
            Json(SimpleActionResponse {
                success: false,
                message: "New password must be between 8 and 128 characters.".to_string(),
            }),
        );
    }

    if !verify_password(&payload.current_password, &admin.password).unwrap_or(false) {
        return (
            StatusCode::BAD_REQUEST,
            Json(SimpleActionResponse {
                success: false,
                message: "Current password is incorrect.".to_string(),
            }),
        );
    }

    let hashed_pw = match hash_password(&payload.new_password) {
        Ok(h) => h,
        Err(err) => {
            error!("argon2 hash failed during password change: {err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(SimpleActionResponse {
                    success: false,
                    message: "Failed to hash new password.".to_string(),
                }),
            );
        }
    };

    let next_version = admin.session_version.saturating_add(1);
    let mut active: super_admins::ActiveModel = admin.into();
    active.password = Set(hashed_pw);
    active.session_version = Set(next_version);
    active.updated_at = Set(Utc::now().into());

    if let Err(err) = active.update(&state.db).await {
        error!("failed to persist changed admin password: {err}");
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(SimpleActionResponse {
                success: false,
                message: "Failed to update password.".to_string(),
            }),
        );
    }

    let _ = session
        .insert(SESSION_SUPER_ADMIN_VERSION_KEY, next_version)
        .await;

    (
        StatusCode::OK,
        Json(SimpleActionResponse {
            success: true,
            message: "Password updated. All other sessions have been signed out.".to_string(),
        }),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_inr_indian_grouping() {
        assert_eq!(format_inr(0.0, false), "₹0");
        assert_eq!(format_inr(999.0, false), "₹999");
        assert_eq!(format_inr(6450.0, true), "₹6,450.00");
        assert_eq!(format_inr(482940.0, false), "₹4,82,940");
        assert_eq!(format_inr(12345678.5, true), "₹1,23,45,678.50");
        assert_eq!(format_inr(-4500.0, false), "-₹4,500");
    }

    #[test]
    fn categorizes_notification_types() {
        assert_eq!(notification_category("ORDER_PLACED"), "orders");
        assert_eq!(notification_category("PAYMENT_FAILED"), "payments");
        assert_eq!(notification_category("ENQUIRY_NEW"), "enquiries");
        assert_eq!(notification_category("OTHER"), "general");
    }
}
