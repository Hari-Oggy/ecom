use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::dtos::admin_catalog::PaginationDto;

#[derive(Debug, Serialize)]
pub struct CustomerKpiCardDto {
    pub key: String,
    pub title: String,
    pub value: String,
    pub subtitle: String,
    pub tone: String,
}

#[derive(Debug, Deserialize)]
pub struct CustomersListQuery {
    pub search: Option<String>,
    /// ALL | email | google
    pub auth_provider: Option<String>,
    /// ALL | FEMALE | MALE | OTHER | UNSPECIFIED
    pub gender: Option<String>,
    /// ALL | ACTIVE | INACTIVE
    pub status: Option<String>,
    /// ALL | HAS_ORDERS | NO_ORDERS
    pub orders_filter: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct CustomerAddressDto {
    pub id: Uuid,
    pub user_id: Uuid,
    pub address_line_1: String,
    pub address_line_2: Option<String>,
    pub city: String,
    pub state: String,
    pub pincode: String,
    pub is_default: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize)]
pub struct CustomerListItemDto {
    pub id: Uuid,
    pub username: String,
    pub email: String,
    pub phone: Option<String>,
    pub avatar_url: Option<String>,
    pub gender: Option<String>,
    pub role: String,
    pub auth_provider: String,
    pub is_active: bool,
    pub deactivated_at: Option<String>,
    pub default_address: Option<CustomerAddressDto>,
    pub address_count: usize,
    pub order_count: usize,
    pub total_spend: f64,
    pub total_spend_display: String,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct CustomersListResponseDto {
    pub kpi_cards: Vec<CustomerKpiCardDto>,
    pub items: Vec<CustomerListItemDto>,
    pub pagination: PaginationDto,
}

#[derive(Debug, Serialize)]
pub struct CustomerOrderSummaryDto {
    pub id: Uuid,
    pub order_number: String,
    pub order_status: String,
    pub payment_status: String,
    pub total_amount: f64,
    pub total_display: String,
    pub courier_name: Option<String>,
    pub tracking_number: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct CustomerDetailDto {
    pub id: Uuid,
    pub username: String,
    pub email: String,
    pub phone: Option<String>,
    pub avatar_url: Option<String>,
    pub gender: Option<String>,
    pub role: String,
    pub auth_provider: String,
    pub is_active: bool,
    pub deactivated_at: Option<String>,
    pub order_count: usize,
    pub total_spend: f64,
    pub total_spend_display: String,
    pub created_at: String,
    pub updated_at: String,
    pub addresses: Vec<CustomerAddressDto>,
    pub recent_orders: Vec<CustomerOrderSummaryDto>,
}

/// Unified upsert payload for POST /api/admin/customers (`id` omitted = create, present = update)
#[derive(Debug, Deserialize)]
pub struct UpsertCustomerDto {
    pub id: Option<Uuid>,
    pub username: String,
    pub email: String,
    pub phone: Option<String>,
    pub gender: Option<String>,
    /// Optional password for creating a new email customer or resetting an existing one
    pub password: Option<String>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Serialize)]
pub struct CustomerMutationResponseDto {
    pub success: bool,
    pub message: String,
    pub customer: CustomerDetailDto,
}

#[derive(Debug, Deserialize)]
pub struct CustomerStatusDto {
    pub is_active: bool,
}

/// Unified upsert payload for POST /api/admin/customers/addresses
#[derive(Debug, Deserialize)]
pub struct UpsertCustomerAddressDto {
    pub id: Option<Uuid>,
    pub user_id: Uuid,
    pub address_line_1: String,
    pub address_line_2: Option<String>,
    pub city: String,
    pub state: String,
    pub pincode: String,
    pub is_default: Option<bool>,
}

#[derive(Debug, Serialize)]
pub struct AddressMutationResponseDto {
    pub success: bool,
    pub message: String,
    pub address: CustomerAddressDto,
}

#[derive(Debug, Serialize)]
pub struct CustomerSimpleResponseDto {
    pub success: bool,
    pub message: String,
}
