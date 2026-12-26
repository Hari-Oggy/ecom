use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

#[derive(Debug, Deserialize)]
pub struct SignUpDto {
    #[serde(alias = "full_name", alias = "name")]
    pub username: String,
    pub email: String,
    pub password: String,
    pub phone: Option<String>,
    pub gender: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SignInDto {
    #[serde(alias = "username")]
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct AdminLoginDto {
    #[serde(alias = "username", alias = "email")]
    pub identifier: String,
    pub password: String,
    pub remember_me: Option<bool>,
    #[allow(dead_code)]
    pub recaptcha_token: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AdminProfileDto {
    pub id: i32,
    pub username: String,
    pub email: String,
    pub phone: Option<String>,
    pub avatar_url: Option<String>,
    pub has_google_linked: bool,
    pub last_login_at: Option<chrono::DateTime<chrono::Utc>>,
}

#[derive(Debug, Serialize)]
pub struct AdminAuthResponse {
    pub success: bool,
    pub message: String,
    pub admin: Option<AdminProfileDto>,
}

#[derive(Debug, Deserialize)]
pub struct AdminForgotPasswordDto {
    #[serde(alias = "email", alias = "username")]
    pub identifier: String,
}

#[derive(Debug, Serialize)]
pub struct AdminForgotPasswordResponse {
    pub success: bool,
    pub message: String,
    pub cooldown_seconds: u64,
}

#[derive(Debug, Deserialize)]
pub struct AdminVerifyOtpDto {
    #[serde(alias = "email", alias = "username")]
    pub identifier: String,
    pub otp: String,
}

#[derive(Debug, Serialize)]
pub struct AdminVerifyOtpResponse {
    pub success: bool,
    pub message: String,
    pub reset_token: Option<String>,
    pub remaining_attempts: Option<i32>,
}

#[derive(Debug, Deserialize)]
pub struct AdminResetPasswordDto {
    pub reset_token: String,
    pub new_password: String,
}

#[derive(Debug, Serialize)]
pub struct UserResponseDto {
    pub id: Uuid,
    pub username: String,
    pub email: String,
    pub phone: Option<String>,
    pub avatar_url: Option<String>,
    pub gender: Option<String>,
    pub auth_provider: String, // "email" or "google"
    pub created_at: Option<chrono::DateTime<chrono::Utc>>,
}

#[derive(Debug, Deserialize)]
pub struct UserForgotPasswordDto {
    pub email: String,
}

#[derive(Debug, Serialize)]
pub struct UserForgotPasswordResponse {
    pub success: bool,
    pub message: String,
    pub cooldown_seconds: u64,
}

#[derive(Debug, Deserialize)]
pub struct UserVerifyOtpDto {
    pub email: String,
    pub otp: String,
}

#[derive(Debug, Serialize)]
pub struct UserVerifyOtpResponse {
    pub success: bool,
    pub message: String,
    pub reset_token: Option<String>,
    pub remaining_attempts: Option<i32>,
}

#[derive(Debug, Deserialize)]
pub struct UserResetPasswordDto {
    pub reset_token: String,
    pub new_password: String,
}

#[derive(Debug, Serialize)]
pub struct StorefrontConfigDto {
    pub site_name: String,
    pub store_tagline: Option<String>,
    pub logo_url: Option<String>,
    pub favicon_url: Option<String>,
    pub support_email: Option<String>,
    pub support_phone: Option<String>,
    pub under_maintenance: bool,
    pub maintenance_message: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub success: bool,
    pub message: String,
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

#[derive(Debug, Deserialize, Validate)]
pub struct CreateSeoDto {
    #[serde(alias = "path")]
    #[validate(length(min = 1, message = "Path cannot be empty"))]
    pub page_path: String,
    pub entity_type: Option<String>,
    pub entity_id: Option<Uuid>,
    #[serde(alias = "title")]
    #[validate(length(max = 100, message = "Meta title cannot exceed 100 characters"))]
    pub meta_title: Option<String>,
    #[serde(alias = "description")]
    #[validate(length(max = 300, message = "Meta description cannot exceed 300 characters"))]
    pub meta_description: Option<String>,
    pub canonical_url: Option<String>,
    pub robots: Option<String>,
    #[serde(alias = "name")]
    #[validate(length(max = 30, message = "og_title cannot exceed 30 characters"))]
    pub og_title: Option<String>,
    pub og_description: Option<String>,
    #[serde(alias = "og_image")]
    pub og_image_url: Option<String>,
    pub og_type: Option<String>,
    pub twitter_card: Option<String>,
    pub structured_data: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateSeoDto {
    #[serde(alias = "path")]
    #[validate(length(min = 1, message = "Path cannot be empty"))]
    pub page_path: Option<String>,
    pub entity_type: Option<String>,
    pub entity_id: Option<Uuid>,
    #[serde(alias = "title")]
    #[validate(length(max = 100, message = "Meta title cannot exceed 100 characters"))]
    pub meta_title: Option<String>,
    #[serde(alias = "description")]
    #[validate(length(max = 300, message = "Meta description cannot exceed 300 characters"))]
    pub meta_description: Option<String>,
    pub canonical_url: Option<String>,
    pub robots: Option<String>,
    #[serde(alias = "name")]
    #[validate(length(max = 30, message = "og_title cannot exceed 30 characters"))]
    pub og_title: Option<String>,
    pub og_description: Option<String>,
    #[serde(alias = "og_image")]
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
