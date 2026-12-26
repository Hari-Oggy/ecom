use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::dtos::admin_catalog::PaginationDto;

#[derive(Debug, Serialize)]
pub struct EngagementKpiCardDto {
    pub key: String,
    pub title: String,
    pub value: String,
    pub subtitle: String,
    pub tone: String,
}

// === Reviews ===

#[derive(Debug, Deserialize)]
pub struct ReviewsListQuery {
    pub search: Option<String>,
    /// ALL | APPROVED | PENDING
    pub status: Option<String>,
    /// 1..=5
    pub rating: Option<i32>,
    /// ALL | VERIFIED | UNVERIFIED
    pub verified: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct AdminReviewItemDto {
    pub id: Uuid,
    pub product_id: Uuid,
    pub product_name: String,
    pub product_slug: String,
    pub user_id: Uuid,
    pub customer_name: String,
    pub customer_email: String,
    pub order_id: Option<Uuid>,
    pub rating: i32,
    pub comment: Option<String>,
    pub is_verified_purchase: bool,
    pub is_approved: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize)]
pub struct ReviewsListResponseDto {
    pub kpi_cards: Vec<EngagementKpiCardDto>,
    pub items: Vec<AdminReviewItemDto>,
    pub pagination: PaginationDto,
    pub total_reviews_all: u64,
    pub total_enquiries_all: u64,
}

/// Unified upsert / moderation payload for POST /api/admin/reviews
#[derive(Debug, Deserialize)]
pub struct UpsertReviewDto {
    pub id: Uuid,
    pub is_approved: bool,
    pub comment: Option<String>,
    pub rating: Option<i32>,
    pub is_verified_purchase: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct BulkModerateReviewsDto {
    pub ids: Vec<Uuid>,
    /// APPROVE | HIDE | DELETE
    pub action: String,
}

#[derive(Debug, Serialize)]
pub struct BulkActionResponseDto {
    pub success: bool,
    pub message: String,
    pub affected_count: u64,
}

// === Enquiries ===

#[derive(Debug, Deserialize)]
pub struct EnquiriesListQuery {
    pub search: Option<String>,
    /// ALL | OPEN | REPLIED | CLOSED
    pub status: Option<String>,
    /// ALL | GENERAL | BULK | PRODUCT
    pub enquiry_type: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct AdminEnquiryItemDto {
    pub id: Uuid,
    pub user_id: Option<Uuid>,
    pub product_id: Option<Uuid>,
    pub product_name: Option<String>,
    pub enquiry_type: String,
    pub name: String,
    pub email: String,
    pub phone: Option<String>,
    pub subject: String,
    pub message: String,
    pub status: String,
    pub admin_reply: Option<String>,
    pub replied_by_id: Option<i32>,
    pub replied_by_name: Option<String>,
    pub replied_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize)]
pub struct EnquiriesListResponseDto {
    pub kpi_cards: Vec<EngagementKpiCardDto>,
    pub items: Vec<AdminEnquiryItemDto>,
    pub pagination: PaginationDto,
    pub total_reviews_all: u64,
    pub total_enquiries_all: u64,
}

/// Unified upsert / reply payload for POST /api/admin/enquiries
#[derive(Debug, Deserialize)]
pub struct UpsertEnquiryDto {
    pub id: Uuid,
    pub status: String,
    pub admin_reply: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct EngagementSimpleResponseDto {
    pub success: bool,
    pub message: String,
}
