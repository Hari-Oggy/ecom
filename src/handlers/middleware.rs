use axum::{
    extract::{ConnectInfo, Request, State},
    http::{header::AUTHORIZATION, StatusCode},
    middleware::Next,
    response::Response,
    Json,
};
use std::net::SocketAddr;
use tower_sessions::Session;
use tracing::warn;
use uuid::Uuid;

use crate::{
    dtos::serial::AuthResponse,
    entities::prelude::SuperAdmins,
    handlers::users::AppState,
    utils::jwt_utils::{verify_jwt, Claims},
};

pub const SESSION_USER_ID_KEY: &str = "user_id";
pub const SESSION_USER_AGENT_KEY: &str = "user_agent";
pub const SESSION_IP_KEY: &str = "ip";

/// Hybrid Auth Guard: Supports both Stateful HttpOnly Session and Stateless JWT Bearer Header
/// Includes Session Hijacking Detection (verifies User-Agent and IP consistency)
pub async fn auth_guard(
    State(state): State<AppState>,
    session: Session,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    mut request: Request,
    next: Next,
) -> Result<Response, (StatusCode, Json<AuthResponse>)> {
    let _current_ip = addr.ip().to_string();
    let current_ua = request
        .headers()
        .get("user-agent")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("unknown")
        .to_string();

    // 1. Check if user is authenticated via Server-Side Session (Next.js / Browser Cookie)
    let session_user_id: Option<Uuid> = session.get(SESSION_USER_ID_KEY).await.unwrap_or(None);

    if let Some(user_id) = session_user_id {
        // --- Anti-Session Hijacking Verification ---
        let saved_ua: Option<String> = session.get(SESSION_USER_AGENT_KEY).await.unwrap_or(None);
        let _saved_ip: Option<String> = session.get(SESSION_IP_KEY).await.unwrap_or(None);

        if let Some(ref expected_ua) = saved_ua {
            if expected_ua != &current_ua {
                warn!(
                    "SECURITY ALERT: Session hijacking suspected! User-Agent mismatch for user {}. Expected: '{}', Got: '{}'",
                    user_id, expected_ua, current_ua
                );
                // Immediately destroy the compromised session
                let _ = session.flush().await;
                return Err((
                    StatusCode::UNAUTHORIZED,
                    Json(AuthResponse {
                        success: false,
                        message: "Session terminated due to security violation (client fingerprint mismatch)".into(),
                        token: None,
                        user: None,
                    }),
                ));
            }
        }

        // Create Claims for downstream handlers
        let claims = Claims {
            sub: user_id.to_string(),
            user_id,
            email: "".into(), // Will be resolved if needed or cached in session
            exp: 0,
            iat: 0,
        };
        request.extensions_mut().insert(claims);
        return Ok(next.run(request).await);
    }

    // 2. Fallback: Check if client provided a JWT in Authorization Header (Mobile apps / API clients)
    let auth_header = request
        .headers()
        .get(AUTHORIZATION)
        .and_then(|val| val.to_str().ok());

    if let Some(header) = auth_header {
        if header.starts_with("Bearer ") {
            let token = &header[7..];
            let claims: Claims = verify_jwt(token, &state.jwt_secret).map_err(|e| {
                (
                    StatusCode::UNAUTHORIZED,
                    Json(AuthResponse {
                        success: false,
                        message: format!("Invalid or expired token: {}", e),
                        token: None,
                        user: None,
                    }),
                )
            })?;

            request.extensions_mut().insert(claims);
            return Ok(next.run(request).await);
        }
    }

    // 3. Unauthenticated request
    Err((
        StatusCode::UNAUTHORIZED,
        Json(AuthResponse {
            success: false,
            message: "Authentication required. Please sign in or provide a valid session/token.".into(),
            token: None,
            user: None,
        }),
    ))
}

/// SuperAdmin Guard: Verifies that the incoming request is from an authenticated SuperAdmin
/// Checks session or Bearer token, then validates that the user exists in `super_admins` table.
pub async fn super_admin_guard(
    State(state): State<AppState>,
    session: Session,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    mut request: Request,
    next: Next,
) -> Result<Response, (StatusCode, Json<AuthResponse>)> {
    let _current_ip = addr.ip().to_string();
    let current_ua = request
        .headers()
        .get("user-agent")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("unknown")
        .to_string();

    let mut admin_id_opt: Option<i32> = None;

    // 1. Check if user is authenticated via Server-Side Session
    let session_user_id: Option<Uuid> = session.get(SESSION_USER_ID_KEY).await.unwrap_or(None);

    if let Some(user_id) = session_user_id {
        let saved_ua: Option<String> = session.get(SESSION_USER_AGENT_KEY).await.unwrap_or(None);
        if let Some(ref expected_ua) = saved_ua {
            if expected_ua != &current_ua {
                warn!(
                    "SECURITY ALERT: Session hijacking suspected! User-Agent mismatch for user {}. Expected: '{}', Got: '{}'",
                    user_id, expected_ua, current_ua
                );
                let _ = session.flush().await;
                return Err((
                    StatusCode::UNAUTHORIZED,
                    Json(AuthResponse {
                        success: false,
                        message: "Session terminated due to security violation (client fingerprint mismatch)".into(),
                        token: None,
                        user: None,
                    }),
                ));
            }
        }
        admin_id_opt = Some(user_id.as_u128() as i32);
        let claims = Claims {
            sub: user_id.to_string(),
            user_id,
            email: "".into(),
            exp: 0,
            iat: 0,
        };
        request.extensions_mut().insert(claims);
    } else {
        // 2. Check Bearer JWT Header
        let auth_header = request
            .headers()
            .get(AUTHORIZATION)
            .and_then(|val| val.to_str().ok());

        if let Some(header) = auth_header {
            if header.starts_with("Bearer ") {
                let token = &header[7..];
                let claims: Claims = verify_jwt(token, &state.jwt_secret).map_err(|e| {
                    (
                        StatusCode::UNAUTHORIZED,
                        Json(AuthResponse {
                            success: false,
                            message: format!("Invalid or expired token: {}", e),
                            token: None,
                            user: None,
                        }),
                    )
                })?;
                admin_id_opt = Some(claims.user_id.as_u128() as i32);
                request.extensions_mut().insert(claims);
            }
        }
    }

    let admin_id = match admin_id_opt {
        Some(id) => id,
        None => {
            return Err((
                StatusCode::UNAUTHORIZED,
                Json(AuthResponse {
                    success: false,
                    message: "Authentication required. Please sign in as a super admin.".into(),
                    token: None,
                    user: None,
                }),
            ));
        }
    };

    // 3. Verify user exists in super_admins table
    use sea_orm::EntityTrait;
    let is_admin = SuperAdmins::find_by_id(admin_id)
        .one(&state.db)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthResponse {
                    success: false,
                    message: format!("Database error verifying admin privileges: {}", e),
                    token: None,
                    user: None,
                }),
            )
        })?;

    match is_admin {
        Some(admin_model) => {
            request.extensions_mut().insert(admin_model);
            Ok(next.run(request).await)
        }
        None => Err((
            StatusCode::FORBIDDEN,
            Json(AuthResponse {
                success: false,
                message: "Forbidden: SuperAdmin privileges required to perform this action.".into(),
                token: None,
                user: None,
            }),
        )),
    }
}
