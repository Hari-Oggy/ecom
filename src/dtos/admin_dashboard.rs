use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize)]
#[serde(untagged)]
pub enum KpiDisplayValue {
    Text(String),
    Number(i64),
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardCardDto {
    pub key: &'static str,
    pub title: &'static str,
    pub value: KpiDisplayValue,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub amount: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub currency: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub count: Option<i64>,
    pub subtitle: String,
    /// Visual tone calculated by backend: "positive" | "warning" | "error" | "neutral"
    pub tone: &'static str,
    pub metrics: serde_json::Value,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardOrderDto {
    pub id: Uuid,
    pub order_number: String,
    pub created_at: DateTime<Utc>,
    pub customer_name: String,
    pub customer_email: String,
    pub shipping_city: Option<String>,
    pub shipping_state: Option<String>,
    pub item_count: i64,
    pub gateway: Option<String>,
    pub payment_method: Option<String>,
    pub payment_status: String,
    pub order_status: String,
    pub total_amount: f64,
    pub total_display: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct StockVariantItemDto {
    pub id: Uuid,
    pub product_id: Uuid,
    pub product_name: String,
    pub product_image: String,
    pub sku: String,
    pub color_name: Option<String>,
    pub color_hex: Option<String>,
    pub cut_length_label: Option<String>,
    pub stock_quantity: i32,
    /// "OUT_OF_STOCK" | "CRITICAL" | "LOW"
    pub severity: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct StockDetailsDto {
    pub low_stock_threshold: i32,
    pub total_products: i64,
    pub total_variants: i64,
    pub in_stock_count: i64,
    pub low_stock_count: i64,
    pub out_of_stock_count: i64,
    pub low_stock_variants: Vec<StockVariantItemDto>,
}

#[derive(Debug, Clone, Serialize)]
pub struct GatewayBreakdownDto {
    pub gateway: String,
    pub label: String,
    pub count: i64,
    pub captured_amount: f64,
    pub captured_amount_display: String,
    pub share_percentage: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardPaymentDto {
    pub id: Uuid,
    pub order_id: Uuid,
    pub order_number: String,
    pub customer_name: String,
    pub gateway: String,
    pub payment_method: String,
    pub amount: f64,
    pub amount_display: String,
    pub currency: String,
    pub status: String,
    pub failure_reason: Option<String>,
    pub paid_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PaymentsSummaryDto {
    pub total_payments_30d: i64,
    pub captured_count_30d: i64,
    pub failed_count_30d: i64,
    pub pending_count_30d: i64,
    pub capture_rate_percentage: f64,
    pub captured_amount_30d: f64,
    pub captured_amount_display: String,
    pub gateways: Vec<GatewayBreakdownDto>,
    pub recent_payments: Vec<DashboardPaymentDto>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardReviewDto {
    pub id: Uuid,
    pub product_id: Uuid,
    pub product_name: String,
    pub customer_name: String,
    pub rating: i32,
    pub comment: Option<String>,
    pub is_verified_purchase: bool,
    pub is_approved: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ReviewsSectionDto {
    pub pending_count: i64,
    pub approved_count: i64,
    pub total_count: i64,
    pub items: Vec<DashboardReviewDto>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardEnquiryDto {
    pub id: Uuid,
    pub product_id: Option<Uuid>,
    pub enquiry_type: String,
    pub name: String,
    pub email: String,
    pub phone: Option<String>,
    pub subject: String,
    pub message: String,
    pub status: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct EnquiriesSectionDto {
    pub open_count: i64,
    pub replied_count: i64,
    pub closed_count: i64,
    pub total_count: i64,
    pub items: Vec<DashboardEnquiryDto>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardResponseDto {
    pub dashboard_cards: Vec<DashboardCardDto>,
    pub recent_orders: Vec<DashboardOrderDto>,
    pub stock_details: StockDetailsDto,
    pub payments_summary: PaymentsSummaryDto,
    pub reviews: ReviewsSectionDto,
    pub enquiries: EnquiriesSectionDto,
    pub unread_notifications_count: i64,
    pub generated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct DashboardQuery {
    pub low_stock_threshold: Option<i32>,
    pub limit: Option<u64>,
}

#[derive(Debug, Deserialize)]
pub struct NotificationsQuery {
    pub filter: Option<String>,
    pub limit: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct NotificationItemDto {
    pub id: Uuid,
    pub notification_type: String,
    pub category: &'static str,
    pub title: String,
    pub message: Option<String>,
    pub reference_id: Option<Uuid>,
    pub is_read: bool,
    pub read_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct EssentialAlertDto {
    pub key: &'static str,
    pub severity: &'static str,
    pub title: String,
    pub message: String,
    pub count: i64,
    pub link: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct NotificationsResponseDto {
    pub success: bool,
    pub unread_count: i64,
    pub essential_alerts_count: i64,
    pub essential_alerts: Vec<EssentialAlertDto>,
    pub items: Vec<NotificationItemDto>,
}

#[derive(Debug, Deserialize)]
pub struct ModerateReviewDto {
    /// "approve" | "reject"
    pub action: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateEnquiryStatusDto {
    /// "OPEN" | "REPLIED" | "CLOSED"
    pub status: String,
    pub admin_reply: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ChangeAdminPasswordDto {
    pub current_password: String,
    pub new_password: String,
}

#[derive(Debug, Serialize)]
pub struct SimpleActionResponse {
    pub success: bool,
    pub message: String,
}
