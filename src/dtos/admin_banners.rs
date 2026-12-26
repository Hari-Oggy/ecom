use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::dtos::admin_catalog::PaginationDto;

#[derive(Debug, Serialize)]
pub struct BannerKpiCardDto {
    pub key: String,
    pub title: String,
    pub value: String,
    pub subtitle: String,
    pub tone: String,
}

#[derive(Debug, Deserialize)]
pub struct BannersListQuery {
    pub search: Option<String>,
    /// ALL | permanent | scheduled
    pub display_type: Option<String>,
    /// ALL | LIVE | SCHEDULED | EXPIRED | INACTIVE
    pub status: Option<String>,
    /// ALL | image | video
    pub media_type: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct BannerItemDto {
    pub id: Uuid,
    pub title: Option<String>,
    pub subtitle: Option<String>,
    pub image_video: String,
    /// Desktop: 'image' | 'video'
    pub media_type: String,
    pub thumbnail_url: Option<String>,
    pub mobile_image_video: Option<String>,
    /// Mobile: 'image' | 'video'
    pub mobile_media_type: Option<String>,
    pub mobile_thumbnail_url: Option<String>,
    pub redirect_url: Option<String>,
    pub cta_label: Option<String>,
    /// 'permanent' | 'scheduled'
    pub display_type: String,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub display_order: i32,
    pub is_active: bool,
    /// Computed server-side: LIVE | SCHEDULED | EXPIRED | INACTIVE
    pub live_status: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize)]
pub struct BannersListResponseDto {
    pub kpi_cards: Vec<BannerKpiCardDto>,
    pub items: Vec<BannerItemDto>,
    pub pagination: PaginationDto,
}

#[derive(Debug, Serialize)]
pub struct BannerMutationResponseDto {
    pub success: bool,
    pub message: String,
    pub banner: BannerItemDto,
}

#[derive(Debug, Deserialize)]
pub struct BannerToggleDto {
    pub is_active: bool,
}

#[derive(Debug, Deserialize)]
pub struct BannerReorderDto {
    pub ordered_ids: Vec<Uuid>,
}

#[derive(Debug, Serialize)]
pub struct BannerSimpleResponseDto {
    pub success: bool,
    pub message: String,
}
