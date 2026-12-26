use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use uuid::Uuid;

use crate::dtos::admin_catalog::PaginationDto;

#[derive(Debug, Serialize)]
pub struct SeoKpiCardDto {
    pub key: String,
    pub title: String,
    pub value: String,
    pub subtitle: String,
    pub tone: String,
}

#[derive(Debug, Deserialize)]
pub struct SeoListQuery {
    pub search: Option<String>,
    /// ALL | page | product | category | collection
    pub entity_type: Option<String>,
    /// ALL | GOOD | WARNING | MISSING
    pub health: Option<String>,
    /// ALL | INDEX | NOINDEX
    pub robots: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct AdminSeoItemDto {
    pub id: Uuid,
    pub page_path: String,
    pub entity_type: String,
    pub entity_id: Option<Uuid>,
    pub meta_title: Option<String>,
    pub meta_description: Option<String>,
    pub canonical_url: Option<String>,
    pub robots: Option<String>,
    pub og_title: Option<String>,
    pub og_description: Option<String>,
    pub og_image_url: Option<String>,
    pub og_type: Option<String>,
    pub twitter_card: Option<String>,
    pub structured_data: Option<JsonValue>,
    /// Server-computed health: GOOD | WARNING | MISSING
    pub health: String,
    pub health_issues: Vec<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize)]
pub struct SeoListResponseDto {
    pub kpi_cards: Vec<SeoKpiCardDto>,
    pub items: Vec<AdminSeoItemDto>,
    pub pagination: PaginationDto,
}

#[derive(Debug, Serialize)]
pub struct SeoMutationResponseDto {
    pub success: bool,
    pub message: String,
    pub item: AdminSeoItemDto,
}

#[derive(Debug, Serialize)]
pub struct SeoSimpleResponseDto {
    pub success: bool,
    pub message: String,
}
