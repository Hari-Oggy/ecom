use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SocialLinkItem {
    pub platform: String,
    pub url: String,
    #[serde(default)]
    pub handle: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginMediaItem {
    pub id: Uuid,
    /// 'image' | 'video'
    pub media_type: String,
    pub url: String,
    #[serde(default)]
    pub thumbnail_url: Option<String>,
    #[serde(default)]
    pub label: Option<String>,
    #[serde(default)]
    pub display_order: i32,
}

#[derive(Debug, Serialize)]
pub struct SiteSettingsDto {
    pub id: i32,
    pub site_name: String,
    pub store_tagline: Option<String>,
    pub logo_url: Option<String>,
    pub favicon_url: Option<String>,
    pub support_email: Option<String>,
    pub support_phone: Option<String>,
    pub privacy_policy: Option<String>,
    pub terms_condition: Option<String>,
    pub return_refund_policy: Option<String>,
    pub under_maintenance: bool,
    pub maintenance_message: Option<String>,
    pub social_links: Vec<SocialLinkItem>,
    pub admin_login_headline: Option<String>,
    pub admin_login_subtext: Option<String>,
    pub admin_login_media: Vec<LoginMediaItem>,
    pub updated_by_id: Option<i32>,
    pub updated_by_name: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize)]
pub struct SiteSettingsResponseDto {
    pub success: bool,
    pub message: String,
    pub settings: SiteSettingsDto,
}

#[derive(Debug, Deserialize)]
pub struct MaintenanceToggleDto {
    pub under_maintenance: bool,
    pub maintenance_message: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ReorderLoginMediaDto {
    pub ordered_ids: Vec<Uuid>,
}

/// Public subset returned by GET /api/admin/auth/login-media (no auth required)
#[derive(Debug, Serialize)]
pub struct PublicLoginMediaResponseDto {
    pub site_name: String,
    pub logo_url: Option<String>,
    pub admin_login_headline: Option<String>,
    pub admin_login_subtext: Option<String>,
    pub media: Vec<LoginMediaItem>,
}
