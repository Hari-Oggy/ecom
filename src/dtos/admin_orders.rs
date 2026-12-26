use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::admin_catalog::PaginationDto;

#[derive(Debug, Clone, Serialize)]
pub struct OrderKpiCardDto {
    pub key: &'static str,
    pub title: &'static str,
    pub primary_value: String,
    pub secondary_value: String,
    pub filter_key: &'static str,
    pub tone: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderLineItemDto {
    pub id: Uuid,
    pub product_id: Uuid,
    pub product_name_snapshot: String,
    pub product_image_snapshot: Option<String>,
    pub quantity: i32,
    pub unit_price: f64,
    pub unit_price_display: String,
    pub total_price: f64,
    pub total_price_display: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderPaymentDto {
    pub id: Uuid,
    pub gateway: String,
    pub gateway_order_id: Option<String>,
    pub gateway_payment_id: Option<String>,
    pub payment_method: String,
    pub payment_reference: Option<String>,
    pub payment_proof_url: Option<String>,
    pub amount: f64,
    pub amount_display: String,
    pub currency: String,
    pub status: String,
    pub failure_reason: Option<String>,
    pub raw_webhook_payload: Option<serde_json::Value>,
    pub verified_by: Option<i32>,
    pub verified_by_name: Option<String>,
    pub verified_at: Option<DateTime<Utc>>,
    pub paid_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderTimelineStepDto {
    pub key: &'static str,
    pub label: &'static str,
    pub completed: bool,
    pub timestamp: Option<DateTime<Utc>>,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderSummaryItemDto {
    pub id: Uuid,
    pub order_number: String,
    pub user_id: Uuid,
    pub customer_name: String,
    pub customer_email: String,
    pub customer_phone: Option<String>,
    pub shipping_city: Option<String>,
    pub shipping_state: Option<String>,
    pub shipping_pincode: Option<String>,
    pub order_status: String,
    pub payment_status: String,
    pub item_count: i64,
    pub first_item_name: Option<String>,
    pub subtotal: f64,
    pub shipping_fee: f64,
    pub discount_amount: f64,
    pub total_amount: f64,
    pub total_display: String,
    pub gateway: Option<String>,
    pub payment_method: Option<String>,
    pub latest_payment_status: Option<String>,
    pub payment_reference: Option<String>,
    pub courier_name: Option<String>,
    pub tracking_number: Option<String>,
    pub tracking_url: Option<String>,
    pub shipped_at: Option<DateTime<Utc>>,
    pub delivered_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderDetailDto {
    pub id: Uuid,
    pub order_number: String,
    pub user_id: Uuid,
    pub customer_name: String,
    pub customer_email: String,
    pub customer_phone: Option<String>,
    pub order_status: String,
    pub payment_status: String,
    pub subtotal: f64,
    pub subtotal_display: String,
    pub shipping_fee: f64,
    pub shipping_fee_display: String,
    pub discount_amount: f64,
    pub discount_amount_display: String,
    pub total_amount: f64,
    pub total_display: String,
    pub shipping_address: serde_json::Value,
    pub courier_name: Option<String>,
    pub tracking_number: Option<String>,
    pub tracking_url: Option<String>,
    pub customer_notes: Option<String>,
    pub shipped_at: Option<DateTime<Utc>>,
    pub delivered_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub items: Vec<OrderLineItemDto>,
    pub payments: Vec<OrderPaymentDto>,
    pub timeline: Vec<OrderTimelineStepDto>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrdersListResponseDto {
    pub success: bool,
    pub kpi_cards: Vec<OrderKpiCardDto>,
    pub items: Vec<OrderSummaryItemDto>,
    pub pagination: PaginationDto,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderMutationResponseDto {
    pub success: bool,
    pub action: &'static str, // "created" | "updated" | "existing"
    pub deduplicated: bool,
    pub message: String,
    pub data: OrderDetailDto,
}

#[derive(Debug, Deserialize)]
pub struct OrdersListQuery {
    pub search: Option<String>,
    pub status: Option<String>,
    pub payment_filter: Option<String>,
    pub carrier: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Deserialize)]
pub struct DispatchOrderDto {
    pub order_status: Option<String>,
    pub courier_name: Option<String>,
    pub tracking_number: Option<String>,
    pub tracking_url: Option<String>,
    pub notify_customer: Option<bool>,
    pub expected_updated_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Deserialize)]
pub struct BulkOrderStatusDto {
    pub ids: Vec<Uuid>,
    pub order_status: String,
    pub courier_name: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BulkOrderSkippedDto {
    pub id: Uuid,
    pub order_number: String,
    pub reason: String,
}

#[derive(Debug, Serialize)]
pub struct BulkOrderStatusResponseDto {
    pub success: bool,
    pub updated_count: usize,
    pub skipped: Vec<BulkOrderSkippedDto>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct LookupCustomerDto {
    pub id: Uuid,
    pub username: String,
    pub email: String,
    pub phone: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LookupProductDto {
    pub id: Uuid,
    pub pd_name: String,
    pub sale_price: f64,
    pub sale_price_display: String,
    pub pd_image: String,
}

#[derive(Debug, Serialize)]
pub struct OrderLookupOptionsDto {
    pub success: bool,
    pub customers: Vec<LookupCustomerDto>,
    pub products: Vec<LookupProductDto>,
}
