use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct SignUpDto {
    pub username: String,
    pub email: String,
    pub password: String,
    pub phone: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SignInDto {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct UserResponseDto {
    pub id: Uuid,
    pub username: String,
    pub email: String,
    pub phone: Option<String>,
    pub avatar_url: Option<String>,
    pub auth_provider: String, // "email" or "google"
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub success: bool,
    pub message: String,
    pub token: Option<String>,
    pub user: Option<UserResponseDto>,
}

#[derive(Debug, Deserialize)]
pub struct GoogleUserInfo {
    pub id: String,
    pub email: String,
    #[allow(dead_code)]
    pub verified_email: Option<bool>,
    pub name: Option<String>,
    pub picture: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SeoMetadataDto {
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
    pub structured_data: Option<serde_json::Value>,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub updated_at: chrono::DateTime<chrono::Utc>,
}

#[derive(Debug, Deserialize)]
pub struct SeoPathQuery {
    pub path: String,
}

#[derive(Debug, Serialize)]
pub struct SeoResponse {
    pub success: bool,
    pub message: String,
    pub data: Option<SeoMetadataDto>,
}

#[derive(Debug, Deserialize)]
pub struct CreateSeoDto {
    pub page_path: String,
    pub entity_type: Option<String>,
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
    pub structured_data: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateSeoDto {
    pub page_path: Option<String>,
    pub entity_type: Option<String>,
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
    pub structured_data: Option<serde_json::Value>,
}

#[derive(Debug, Serialize)]
pub struct UploadResponse {
    pub success: bool,
    pub message: String,
    pub url: Option<String>,
}
