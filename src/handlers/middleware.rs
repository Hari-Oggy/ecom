use axum::{
    extract::{Request, State},
    http::{header::AUTHORIZATION, StatusCode},
    middleware::Next,
    response::Response,
    Json,
};
use sea_orm::EntityTrait;
use tower_sessions::Session;
use uuid::Uuid;

use crate::{
    dtos::serial::AuthResponse,
    entities::prelude::{SuperAdmins, Users},
    handlers::users::AppState,
    utils::jwt_utils::verify_admin_jwt,
};

pub const SESSION_USER_ID_KEY: &str = "user_id";
pub const SESSION_SUPER_ADMIN_ID_KEY: &str = "super_admin_id";
pub const SESSION_SUPER_ADMIN_VERSION_KEY: &str = "super_admin_session_version";
pub const SESSION_OAUTH_CSRF_KEY: &str = "oauth_csrf_state";
pub const SESSION_OAUTH_PKCE_KEY: &str = "oauth_pkce_verifier";
pub const SESSION_OAUTH_NEXT_KEY: &str = "oauth_next_path";
pub const SESSION_ADMIN_OAUTH_CSRF_KEY: &str = "admin_oauth_csrf_state";
pub const SESSION_ADMIN_OAUTH_PKCE_KEY: &str = "admin_oauth_pkce_verifier";

/// Authenticated storefront user extracted from the server-side session cookie.
#[derive(Debug, Clone)]
pub struct SessionUser {
    pub id: Uuid,
}

/// Storefront Auth Guard: Stateful HttpOnly session + cookie only (no JWT).
/// Also verifies the customer account still exists and has not been deactivated.
pub async fn auth_guard(
    State(state): State<AppState>,
    session: Session,
    mut request: Request,
    next: Next,
) -> Result<Response, (StatusCode, Json<AuthResponse>)> {
    let session_user_id: Option<Uuid> = session.get(SESSION_USER_ID_KEY).await.unwrap_or(None);

    let Some(user_id) = session_user_id else {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(AuthResponse {
                success: false,
                message: "Authentication required. Please sign in.".into(),
                user: None,
            }),
        ));
    };

    let user_opt = Users::find_by_id(user_id)
        .one(&state.db)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthResponse {
                    success: false,
                    message: "Database error verifying session.".into(),
                    user: None,
                }),
            )
        })?;

    match user_opt {
        Some(u) if u.is_active => {
            request.extensions_mut().insert(SessionUser { id: u.id });
            Ok(next.run(request).await)
        }
        Some(_) => {
            let _ = session.flush().await;
            Err((
                StatusCode::FORBIDDEN,
                Json(AuthResponse {
                    success: false,
                    message: "This account has been deactivated. Please contact support.".into(),
                    user: None,
                }),
            ))
        }
        None => {
            let _ = session.flush().await;
            Err((
                StatusCode::UNAUTHORIZED,
                Json(AuthResponse {
                    success: false,
                    message: "Session expired. Please sign in again.".into(),
                    user: None,
                }),
            ))
        }
    }
}

/// SuperAdmin Guard: Strictly validates against the `super_admins` table ONLY.
/// Accepts either:
/// 1. Bearer admin JWT issued by `/api/auth/login` (required by SeaORM Pro React UI), or
/// 2. Server-side `super_admin_id` session cookie set by `/api/auth/login`.
pub async fn super_admin_guard(
    State(state): State<AppState>,
    session: Session,
    mut request: Request,
    next: Next,
) -> Result<Response, (StatusCode, Json<AuthResponse>)> {
    let mut admin_id_opt: Option<i32> = None;

    // 1. Check Bearer admin JWT header first (SeaORM Pro UI / API clients)
    let auth_header = request
        .headers()
        .get(AUTHORIZATION)
        .and_then(|val| val.to_str().ok());

    if let Some(header) = auth_header {
        if let Some(token) = header.strip_prefix("Bearer ") {
            let claims = verify_admin_jwt(token, &state.jwt_secret).map_err(|e| {
                (
                    StatusCode::UNAUTHORIZED,
                    Json(AuthResponse {
                        success: false,
                        message: format!("Invalid or expired admin token: {}", e),
                        user: None,
                    }),
                )
            })?;
            admin_id_opt = Some(claims.admin_id);
        }
    }

    // 2. Fallback: Check server-side SuperAdmin session cookie
    let mut from_session = false;
    if admin_id_opt.is_none() {
        admin_id_opt = session
            .get(SESSION_SUPER_ADMIN_ID_KEY)
            .await
            .unwrap_or(None);
        from_session = admin_id_opt.is_some();
    }

    let admin_id = match admin_id_opt {
        Some(id) => id,
        None => {
            return Err((
                StatusCode::UNAUTHORIZED,
                Json(AuthResponse {
                    success: false,
                    message: "Authentication required. Please sign in as a super admin.".into(),
                    user: None,
                }),
            ));
        }
    };

    // 3. Verify record exists in `super_admins` table
    let admin = SuperAdmins::find_by_id(admin_id)
        .one(&state.db)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthResponse {
                    success: false,
                    message: format!("Database error verifying admin privileges: {}", e),
                    user: None,
                }),
            )
        })?;

    match admin {
        Some(admin_model) => {
            if from_session {
                let sess_version: Option<i32> = session
                    .get(SESSION_SUPER_ADMIN_VERSION_KEY)
                    .await
                    .unwrap_or(None);
                if sess_version != Some(admin_model.session_version) {
                    let _ = session.flush().await;
                    return Err((
                        StatusCode::UNAUTHORIZED,
                        Json(AuthResponse {
                            success: false,
                            message: "Session expired after credential change. Please sign in again.".into(),
                            user: None,
                        }),
                    ));
                }
            }
            request.extensions_mut().insert(admin_model);
            Ok(next.run(request).await)
        }
        None => Err((
            StatusCode::FORBIDDEN,
            Json(AuthResponse {
                success: false,
                message: "Forbidden: SuperAdmin privileges required to perform this action.".into(),
                user: None,
            }),
        )),
    }
}
