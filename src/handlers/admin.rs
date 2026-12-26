use axum::{
    extract::{Extension, State},
    http::StatusCode,
    Json,
};
use sea_orm::{ColumnTrait, EntityTrait, QueryFilter};
use serde::Serialize;
use tower_sessions::Session;

use crate::{
    dtos::serial::SignInDto,
    entities::{prelude::SuperAdmins, super_admins},
    handlers::{middleware::SESSION_SUPER_ADMIN_ID_KEY, users::AppState},
    utils::{auth_utils::verify_password, jwt_utils::generate_admin_jwt},
};

#[derive(Serialize)]
pub struct AdminLoginResponse {
    pub status: String,
    pub r#type: String,
    pub current_authority: String,
    pub token: Option<String>,
}

#[derive(Serialize)]
pub struct CurrentAdminResponse {
    pub success: bool,
    pub data: CurrentAdminData,
}

#[derive(Serialize)]
pub struct CurrentAdminData {
    pub name: String,
    pub email: String,
    pub avatar: String,
    pub userid: String,
    pub access: String,
}

/// GET /api/admin/config: Serves SeaORM Pro frontend configuration
pub async fn admin_config(
    Extension(cfg): Extension<std::sync::Arc<serde_json::Value>>,
) -> Json<serde_json::Value> {
    Json((*cfg).clone())
}

/// POST /api/auth/login: SeaORM Pro Admin login authenticating against the `super_admins` table ONLY.
/// Sets a server-side admin session cookie AND returns the Bearer token required by SeaORM Pro's UI.
pub async fn admin_login(
    session: Session,
    State(state): State<AppState>,
    Json(payload): Json<SignInDto>,
) -> Result<Json<AdminLoginResponse>, (StatusCode, Json<serde_json::Value>)> {
    let identifier = payload.email.trim();
    let lower_identifier = identifier.to_lowercase();

    // Authenticate exclusively from the super_admins table
    let admin_model = SuperAdmins::find()
        .filter(
            super_admins::Column::Email
                .eq(&lower_identifier)
                .or(super_admins::Column::Username.eq(identifier))
                .or(super_admins::Column::Username.eq(&lower_identifier)),
        )
        .one(&state.db)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({
                    "status": "error",
                    "type": "account",
                    "currentAuthority": "guest"
                })),
            )
        })?;

    let admin = match admin_model {
        Some(a) => a,
        None => {
            return Err((
                StatusCode::UNAUTHORIZED,
                Json(serde_json::json!({
                    "status": "error",
                    "type": "account",
                    "currentAuthority": "guest"
                })),
            ));
        }
    };

    if verify_password(&payload.password, &admin.password).unwrap_or(false) {
        let _ = session.insert(SESSION_SUPER_ADMIN_ID_KEY, admin.id).await;
        let token = generate_admin_jwt(admin.id, &admin.email, &state.jwt_secret).ok();

        Ok(Json(AdminLoginResponse {
            status: "ok".into(),
            r#type: "account".into(),
            current_authority: "admin".into(),
            token,
        }))
    } else {
        Err((
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({
                "status": "error",
                "type": "account",
                "currentAuthority": "guest"
            })),
        ))
    }
}

/// GET /api/user/current: Returns currently logged-in SuperAdmin user to SeaORM Pro
pub async fn current_admin(
    Extension(admin): Extension<super_admins::Model>,
) -> Json<CurrentAdminResponse> {
    Json(CurrentAdminResponse {
        success: true,
        data: CurrentAdminData {
            name: admin.username,
            email: admin.email,
            avatar: "https://gw.alipayobjects.com/zos/antfincdn/XAosXuNZyF/BiazfanxmamNRoxxVxka.png".into(),
            userid: admin.id.to_string(),
            access: "admin".into(),
        },
    })
}
