use axum::{
    extract::{Extension, Query, State},
    http::StatusCode,
    response::Redirect,
    Json,
};
use chrono::{Duration, Utc};
use oauth2::{
    AuthorizationCode, CsrfToken, PkceCodeChallenge, PkceCodeVerifier, Scope, TokenResponse,
};
use sea_orm::{
    sea_query::Expr, ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, QueryOrder, Set,
    TransactionTrait,
};
use serde::Deserialize;
use std::sync::OnceLock;
use tower_sessions::{cookie::time::Duration as CookieDuration, Expiry, Session};
use tracing::{error, info, warn};

use crate::{
    dtos::serial::{
        AdminAuthResponse, AdminForgotPasswordDto, AdminForgotPasswordResponse, AdminLoginDto,
        AdminProfileDto, AdminResetPasswordDto, AdminVerifyOtpDto, AdminVerifyOtpResponse,
        GoogleUserInfo,
    },
    entities::{
        otp_verifications,
        prelude::{OtpVerifications, SuperAdmins},
        super_admins,
    },
    handlers::{
        middleware::{
            SESSION_ADMIN_OAUTH_CSRF_KEY, SESSION_ADMIN_OAUTH_PKCE_KEY, SESSION_SUPER_ADMIN_ID_KEY,
            SESSION_SUPER_ADMIN_VERSION_KEY,
        },
        users::AppState,
    },
    utils::{
        auth_utils::{hash_password, verify_password},
        email_utils::send_admin_otp_email,
        otp_utils::{
            compute_otp_hmac, compute_reset_token_hmac, constant_time_eq_str, generate_otp_code,
            generate_random_secret_hex, pack_reset_token, parse_reset_token, ADMIN_RESET_PURPOSE,
        },
    },
};

const OTP_EXPIRY_MINUTES: i64 = 10;
const OTP_MAX_ATTEMPTS: i32 = 3;
const OTP_RESEND_COOLDOWN_SECS: i64 = 60;
const MIN_PASSWORD_LEN: usize = 8;
const MAX_PASSWORD_LEN: usize = 128;

fn dummy_password_hash() -> &'static str {
    static HASH: OnceLock<String> = OnceLock::new();
    HASH.get_or_init(|| {
        hash_password("lunara-dummy-timing-guard-never-matches-any-real-secret")
            .expect("failed to compute dummy argon2 hash")
    })
}

fn admin_to_dto(admin: &super_admins::Model) -> AdminProfileDto {
    AdminProfileDto {
        id: admin.id,
        username: admin.username.clone(),
        email: admin.email.clone(),
        phone: admin.phone.clone(),
        avatar_url: admin.avatar_url.clone(),
        has_google_linked: admin.google_id.is_some(),
        last_login_at: admin.last_login_at.map(|dt| dt.to_utc()),
    }
}

async fn find_admin_by_identifier(
    db: &sea_orm::DatabaseConnection,
    identifier: &str,
) -> Result<Option<super_admins::Model>, sea_orm::DbErr> {
    let trimmed = identifier.trim();
    let lower = trimmed.to_ascii_lowercase();
    if trimmed.is_empty() {
        return Ok(None);
    }

    SuperAdmins::find()
        .filter(
            super_admins::Column::Email
                .eq(&lower)
                .or(super_admins::Column::Username.eq(trimmed))
                .or(super_admins::Column::Username.eq(&lower)),
        )
        .one(db)
        .await
}

async fn establish_admin_session(
    session: &Session,
    admin_id: i32,
    session_version: i32,
    remember_me: bool,
) -> Result<(), String> {
    session
        .cycle_id()
        .await
        .map_err(|e| format!("failed to rotate session id: {e}"))?;

    session
        .insert(SESSION_SUPER_ADMIN_ID_KEY, admin_id)
        .await
        .map_err(|e| format!("failed to store admin session id: {e}"))?;

    session
        .insert(SESSION_SUPER_ADMIN_VERSION_KEY, session_version)
        .await
        .map_err(|e| format!("failed to store admin session version: {e}"))?;

    let expiry = if remember_me {
        Expiry::OnInactivity(CookieDuration::days(7))
    } else {
        Expiry::OnSessionEnd
    };
    session.set_expiry(Some(expiry));

    Ok(())
}

// =============================================================================
// Google reCAPTCHA v2 Verification Helper (DISABLED during initial development)
// To enable in production:
// 1. Set RECAPTCHA_SECRET_KEY in `.env`
// 2. Uncomment the call site inside `admin_panel_login` below
// 3. Uncomment the `<RecaptchaV2 />` widget inside `admin/src/pages/LoginPage.tsx`
// =============================================================================
// #[derive(Deserialize)]
// struct RecaptchaVerifyResponse {
//     success: bool,
//     #[serde(rename = "error-codes")]
//     error_codes: Option<Vec<String>>,
// }
//
// async fn verify_recaptcha_v2(token: Option<&str>) -> Result<(), (StatusCode, String)> {
//     let secret = match std::env::var("RECAPTCHA_SECRET_KEY") {
//         Ok(s) if !s.trim().is_empty() => s,
//         _ => {
//             return Err((
//                 StatusCode::INTERNAL_SERVER_ERROR,
//                 "recaptcha secret key is not configured on the server".to_string(),
//             ));
//         }
//     };
//
//     let token = token.map(str::trim).filter(|t| !t.is_empty()).ok_or_else(|| {
//         (
//             StatusCode::BAD_REQUEST,
//             "please complete the reCAPTCHA verification".to_string(),
//         )
//     })?;
//
//     let client = reqwest::Client::new();
//     let resp = client
//         .post("https://www.google.com/recaptcha/api/siteverify")
//         .form(&[("secret", secret.as_str()), ("response", token)])
//         .send()
//         .await
//         .map_err(|e| {
//             error!("reCAPTCHA request failed: {e}");
//             (
//                 StatusCode::BAD_GATEWAY,
//                 "could not verify reCAPTCHA challenge".to_string(),
//             )
//         })?;
//
//     let parsed = resp.json::<RecaptchaVerifyResponse>().await.map_err(|e| {
//         error!("reCAPTCHA response parse failed: {e}");
//         (
//             StatusCode::BAD_GATEWAY,
//             "invalid response from reCAPTCHA verifier".to_string(),
//         )
//     })?;
//
//     if !parsed.success {
//         warn!("reCAPTCHA rejected: {:?}", parsed.error_codes);
//         return Err((
//             StatusCode::BAD_REQUEST,
//             "reCAPTCHA verification failed, please try again".to_string(),
//         ));
//     }
//     Ok(())
// }

/// POST /api/admin/auth/login
/// Authenticates a `super_admins` account by username OR email + password.
/// Sets a rotated, HttpOnly Postgres-backed session cookie (no JWT stored in localStorage).
pub async fn admin_panel_login(
    session: Session,
    State(state): State<AppState>,
    Json(payload): Json<AdminLoginDto>,
) -> (StatusCode, Json<AdminAuthResponse>) {
    // --- Uncomment to enforce Google reCAPTCHA v2 on admin login ---
    // if let Err((status, msg)) = verify_recaptcha_v2(payload.recaptcha_token.as_deref()).await {
    //     return (
    //         status,
    //         Json(AdminAuthResponse {
    //             success: false,
    //             message: msg,
    //             admin: None,
    //         }),
    //     );
    // }

    let identifier = payload.identifier.trim();
    if identifier.is_empty() || payload.password.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(AdminAuthResponse {
                success: false,
                message: "Please enter both your username or email and password.".to_string(),
                admin: None,
            }),
        );
    }

    let admin_opt = match find_admin_by_identifier(&state.db, identifier).await {
        Ok(a) => a,
        Err(err) => {
            error!("database error during admin login: {err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AdminAuthResponse {
                    success: false,
                    message: "Internal server error. Please try again.".to_string(),
                    admin: None,
                }),
            );
        }
    };

    let Some(admin) = admin_opt else {
        // Run dummy Argon2 check to equalize timing and prevent username/email enumeration
        let _ = verify_password(&payload.password, dummy_password_hash());
        return (
            StatusCode::UNAUTHORIZED,
            Json(AdminAuthResponse {
                success: false,
                message: "Invalid username/email or password.".to_string(),
                admin: None,
            }),
        );
    };

    if !verify_password(&payload.password, &admin.password).unwrap_or(false) {
        warn!("admin login failed: invalid password for admin id={}", admin.id);
        return (
            StatusCode::UNAUTHORIZED,
            Json(AdminAuthResponse {
                success: false,
                message: "Invalid username/email or password.".to_string(),
                admin: None,
            }),
        );
    }

    let remember_me = payload.remember_me.unwrap_or(true);
    if let Err(err) =
        establish_admin_session(&session, admin.id, admin.session_version, remember_me).await
    {
        error!("{err}");
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AdminAuthResponse {
                success: false,
                message: "Failed to initialize admin session.".to_string(),
                admin: None,
            }),
        );
    }

    let mut active: super_admins::ActiveModel = admin.clone().into();
    active.last_login_at = Set(Some(Utc::now().into()));
    let updated_admin = active.update(&state.db).await.unwrap_or(admin);

    info!("super admin signed in: id={} username={}", updated_admin.id, updated_admin.username);
    (
        StatusCode::OK,
        Json(AdminAuthResponse {
            success: true,
            message: "Signed in successfully.".to_string(),
            admin: Some(admin_to_dto(&updated_admin)),
        }),
    )
}

/// GET /api/admin/auth/me (protected by `super_admin_guard`)
pub async fn admin_me(Extension(admin): Extension<super_admins::Model>) -> Json<AdminAuthResponse> {
    Json(AdminAuthResponse {
        success: true,
        message: "Authenticated admin session active.".to_string(),
        admin: Some(admin_to_dto(&admin)),
    })
}

/// POST /api/admin/auth/logout
pub async fn admin_logout(session: Session) -> (StatusCode, Json<AdminAuthResponse>) {
    if let Err(err) = session.flush().await {
        error!("failed to flush admin session during logout: {err}");
    }
    (
        StatusCode::OK,
        Json(AdminAuthResponse {
            success: true,
            message: "Signed out successfully.".to_string(),
            admin: None,
        }),
    )
}

/// GET /api/admin/auth/google
/// Starts Google OAuth 2.0 Authorization Code flow with PKCE + CSRF state.
pub async fn admin_google_login(session: Session, State(state): State<AppState>) -> Redirect {
    let (pkce_challenge, pkce_verifier) = PkceCodeChallenge::new_random_sha256();
    let (auth_url, csrf_token) = state
        .admin_oauth_client
        .authorize_url(CsrfToken::new_random)
        .add_scope(Scope::new("openid".to_string()))
        .add_scope(Scope::new("email".to_string()))
        .add_scope(Scope::new("profile".to_string()))
        .add_extra_param("prompt", "select_account")
        .set_pkce_challenge(pkce_challenge)
        .url();

    let _ = session
        .insert(SESSION_ADMIN_OAUTH_CSRF_KEY, csrf_token.secret().to_string())
        .await;
    let _ = session
        .insert(SESSION_ADMIN_OAUTH_PKCE_KEY, pkce_verifier.secret().to_string())
        .await;

    Redirect::temporary(auth_url.as_str())
}

#[derive(Deserialize)]
pub struct AdminOAuthCallbackQuery {
    pub code: Option<String>,
    pub state: Option<String>,
    pub error: Option<String>,
}

/// GET /api/admin/auth/google/callback
/// Strictly authenticates existing `super_admins` rows (verified email only, NO auto-signup).
pub async fn admin_google_callback(
    session: Session,
    State(state): State<AppState>,
    Query(query): Query<AdminOAuthCallbackQuery>,
) -> Redirect {
    let panel_base = state.admin_panel_url.trim_end_matches('/');
    let err_redirect = |code: &str| Redirect::temporary(&format!("{panel_base}/login?oauth_error={code}"));

    if query.error.is_some() {
        return err_redirect("google_denied");
    }

    let expected_state: Option<String> = session
        .remove(SESSION_ADMIN_OAUTH_CSRF_KEY)
        .await
        .unwrap_or(None);
    let pkce_verifier_secret: Option<String> = session
        .remove(SESSION_ADMIN_OAUTH_PKCE_KEY)
        .await
        .unwrap_or(None);

    let (Some(expected), Some(received), Some(code), Some(verifier)) = (
        expected_state,
        query.state.as_deref(),
        query.code,
        pkce_verifier_secret,
    ) else {
        warn!("admin google oauth callback missing state, pkce, or code");
        return err_redirect("invalid_state");
    };

    if !constant_time_eq_str(&expected, received) {
        warn!("admin google oauth csrf state mismatch");
        return err_redirect("invalid_state");
    }

    let token_result = match state
        .admin_oauth_client
        .exchange_code(AuthorizationCode::new(code))
        .set_pkce_verifier(PkceCodeVerifier::new(verifier))
        .request_async(oauth2::reqwest::async_http_client)
        .await
    {
        Ok(tr) => tr,
        Err(err) => {
            error!("admin google oauth token exchange failed: {err}");
            return err_redirect("token_exchange_failed");
        }
    };

    let access_token = token_result.access_token().secret();
    let client = reqwest::Client::new();
    let user_info_resp = match client
        .get("https://www.googleapis.com/oauth2/v2/userinfo")
        .bearer_auth(access_token)
        .send()
        .await
    {
        Ok(resp) => resp,
        Err(err) => {
            error!("failed to fetch google userinfo for admin: {err}");
            return err_redirect("userinfo_failed");
        }
    };

    let google_user = match user_info_resp.json::<GoogleUserInfo>().await {
        Ok(info) => info,
        Err(err) => {
            error!("failed to parse google userinfo for admin: {err}");
            return err_redirect("userinfo_failed");
        }
    };

    if google_user.verified_email != Some(true) {
        warn!("admin google oauth rejected unverified email: {}", google_user.email);
        return err_redirect("unverified_email");
    }

    let lower_email = google_user.email.trim().to_ascii_lowercase();
    let admin_opt = match SuperAdmins::find()
        .filter(
            super_admins::Column::GoogleId
                .eq(&google_user.id)
                .or(super_admins::Column::Email.eq(&lower_email)),
        )
        .one(&state.db)
        .await
    {
        Ok(a) => a,
        Err(err) => {
            error!("database error checking super_admins for google oauth: {err}");
            return err_redirect("server_error");
        }
    };

    // Never auto-provision a super admin account via Google OAuth
    let Some(admin) = admin_opt else {
        warn!("admin google oauth blocked non-whitelisted account: {lower_email}");
        return err_redirect("not_authorized");
    };

    let mut active: super_admins::ActiveModel = admin.clone().into();
    if admin.google_id.is_none() {
        active.google_id = Set(Some(google_user.id));
    }
    if admin.avatar_url.is_none() && google_user.picture.is_some() {
        active.avatar_url = Set(google_user.picture);
    }
    active.last_login_at = Set(Some(Utc::now().into()));
    active.updated_at = Set(Utc::now().into());
    let updated = active.update(&state.db).await.unwrap_or(admin);

    if let Err(err) =
        establish_admin_session(&session, updated.id, updated.session_version, true).await
    {
        error!("{err}");
        return err_redirect("session_error");
    }

    info!("super admin signed in via google oauth: id={} email={}", updated.id, updated.email);
    Redirect::temporary(&format!("{panel_base}/dashboard"))
}

/// POST /api/admin/auth/forgot-password
/// Generates a CSPRNG 6-digit OTP, stores only its keyed HMAC-SHA256 digest bound to
/// `(otp_id, purpose, email, otp)`, and sends it via configured Google SMTP credentials.
/// Always responds identically to prevent username/email enumeration.
pub async fn admin_forgot_password(
    State(state): State<AppState>,
    Json(payload): Json<AdminForgotPasswordDto>,
) -> (StatusCode, Json<AdminForgotPasswordResponse>) {
    let generic_ok = (
        StatusCode::OK,
        Json(AdminForgotPasswordResponse {
            success: true,
            message: "If a matching admin account exists, a 6-digit verification code has been sent to its registered email address.".to_string(),
            cooldown_seconds: OTP_RESEND_COOLDOWN_SECS as u64,
        }),
    );

    let identifier = payload.identifier.trim();
    if identifier.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(AdminForgotPasswordResponse {
                success: false,
                message: "Please enter your admin username or registered email address.".to_string(),
                cooldown_seconds: 0,
            }),
        );
    }

    let admin_opt = match find_admin_by_identifier(&state.db, identifier).await {
        Ok(a) => a,
        Err(err) => {
            error!("database error in forgot-password lookup: {err}");
            return generic_ok;
        }
    };

    let Some(admin) = admin_opt else {
        return generic_ok;
    };

    let now = Utc::now();
    let email_lower = admin.email.trim().to_ascii_lowercase();

    // Enforce resend cooldown per admin to prevent email bombing
    if let Ok(Some(latest)) = OtpVerifications::find()
        .filter(otp_verifications::Column::AdminId.eq(admin.id))
        .filter(otp_verifications::Column::Purpose.eq(ADMIN_RESET_PURPOSE))
        .order_by_desc(otp_verifications::Column::CreatedAt)
        .one(&state.db)
        .await
    {
        let elapsed = now.signed_duration_since(latest.created_at.to_utc());
        if elapsed < Duration::seconds(OTP_RESEND_COOLDOWN_SECS) {
            return generic_ok;
        }
    }

    // Invalidate previous pending OTP rows for this admin so only the latest code works
    let _ = OtpVerifications::delete_many()
        .filter(otp_verifications::Column::AdminId.eq(admin.id))
        .filter(otp_verifications::Column::Purpose.eq(ADMIN_RESET_PURPOSE))
        .filter(otp_verifications::Column::UsedAt.is_null())
        .exec(&state.db)
        .await;

    let otp_id = uuid::Uuid::new_v4();
    let otp_code = generate_otp_code();
    let otp_hash = match compute_otp_hmac(
        &state.otp_hmac_secret,
        otp_id,
        ADMIN_RESET_PURPOSE,
        &email_lower,
        &otp_code,
    ) {
        Ok(h) => h,
        Err(err) => {
            error!("{err}");
            return generic_ok;
        }
    };

    let expires_at = now + Duration::minutes(OTP_EXPIRY_MINUTES);
    let otp_row = otp_verifications::ActiveModel {
        id: Set(otp_id),
        user_id: Set(None),
        admin_id: Set(Some(admin.id)),
        email: Set(email_lower.clone()),
        purpose: Set(ADMIN_RESET_PURPOSE.to_string()),
        otp_hash: Set(Some(otp_hash)),
        reset_token_hash: Set(None),
        expires_at: Set(expires_at.into()),
        attempts: Set(0),
        max_attempts: Set(OTP_MAX_ATTEMPTS),
        verified_at: Set(None),
        used_at: Set(None),
        created_at: Set(now.into()),
    };

    if let Err(err) = otp_row.insert(&state.db).await {
        error!("failed to persist admin otp row: {err}");
        return generic_ok;
    }

    if let Some(ref smtp_cfg) = state.smtp_config {
        if let Err(err) =
            send_admin_otp_email(smtp_cfg, &email_lower, &admin.username, &otp_code, OTP_EXPIRY_MINUTES)
                .await
        {
            error!("failed to send admin otp email via smtp: {err}");
        } else {
            info!("dispatched password reset otp email for admin id={}", admin.id);
        }
    } else {
        warn!(
            "smtp credentials (EMAIL_HOST_USER / EMAIL_HOST_PASSWORD) are not configured; otp email was not sent for admin id={}",
            admin.id
        );
        let is_prod = std::env::var("APP_ENV").unwrap_or_default() == "production";
        let log_dev_otp = std::env::var("OTP_DEV_CONSOLE_LOG")
            .map(|v| v.eq_ignore_ascii_case("true") || v == "1")
            .unwrap_or(false);
        if !is_prod && log_dev_otp {
            warn!("[DEV ONLY OTP_DEV_CONSOLE_LOG] admin={} otp={}", admin.username, otp_code);
        }
    }

    generic_ok
}

/// POST /api/admin/auth/verify-otp
/// Verifies the 6-digit OTP using HMAC-SHA256 + constant-time equality,
/// tracks attempts atomically, and issues a single-use `{otp_id}.{secret}` reset token.
pub async fn admin_verify_otp(
    State(state): State<AppState>,
    Json(payload): Json<AdminVerifyOtpDto>,
) -> (StatusCode, Json<AdminVerifyOtpResponse>) {
    let identifier = payload.identifier.trim();
    let otp_code = payload.otp.trim();

    if identifier.is_empty() || otp_code.len() != 6 || !otp_code.bytes().all(|b| b.is_ascii_digit()) {
        return (
            StatusCode::BAD_REQUEST,
            Json(AdminVerifyOtpResponse {
                success: false,
                message: "Enter your username/email and the 6-digit numeric verification code.".to_string(),
                reset_token: None,
                remaining_attempts: None,
            }),
        );
    }

    let admin_opt = match find_admin_by_identifier(&state.db, identifier).await {
        Ok(a) => a,
        Err(err) => {
            error!("database error in verify-otp lookup: {err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AdminVerifyOtpResponse {
                    success: false,
                    message: "Internal server error.".to_string(),
                    reset_token: None,
                    remaining_attempts: None,
                }),
            );
        }
    };

    let Some(admin) = admin_opt else {
        return (
            StatusCode::BAD_REQUEST,
            Json(AdminVerifyOtpResponse {
                success: false,
                message: "Invalid or expired verification code.".to_string(),
                reset_token: None,
                remaining_attempts: None,
            }),
        );
    };

    let now = Utc::now();
    let latest_otp = match OtpVerifications::find()
        .filter(otp_verifications::Column::AdminId.eq(admin.id))
        .filter(otp_verifications::Column::Purpose.eq(ADMIN_RESET_PURPOSE))
        .filter(otp_verifications::Column::VerifiedAt.is_null())
        .filter(otp_verifications::Column::UsedAt.is_null())
        .order_by_desc(otp_verifications::Column::CreatedAt)
        .one(&state.db)
        .await
    {
        Ok(Some(row)) => row,
        Ok(None) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(AdminVerifyOtpResponse {
                    success: false,
                    message: "Invalid or expired verification code. Request a new code.".to_string(),
                    reset_token: None,
                    remaining_attempts: None,
                }),
            );
        }
        Err(err) => {
            error!("database error loading otp row: {err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AdminVerifyOtpResponse {
                    success: false,
                    message: "Internal server error.".to_string(),
                    reset_token: None,
                    remaining_attempts: None,
                }),
            );
        }
    };

    if latest_otp.expires_at.to_utc() <= now {
        return (
            StatusCode::BAD_REQUEST,
            Json(AdminVerifyOtpResponse {
                success: false,
                message: "This verification code has expired. Please request a new code.".to_string(),
                reset_token: None,
                remaining_attempts: Some(0),
            }),
        );
    }

    if latest_otp.attempts >= latest_otp.max_attempts {
        return (
            StatusCode::TOO_MANY_REQUESTS,
            Json(AdminVerifyOtpResponse {
                success: false,
                message: "Too many incorrect attempts. Please request a new verification code.".to_string(),
                reset_token: None,
                remaining_attempts: Some(0),
            }),
        );
    }

    let Some(ref stored_hash) = latest_otp.otp_hash else {
        return (
            StatusCode::BAD_REQUEST,
            Json(AdminVerifyOtpResponse {
                success: false,
                message: "Invalid verification code state. Request a new code.".to_string(),
                reset_token: None,
                remaining_attempts: None,
            }),
        );
    };

    let candidate_hash = match compute_otp_hmac(
        &state.otp_hmac_secret,
        latest_otp.id,
        ADMIN_RESET_PURPOSE,
        &latest_otp.email,
        otp_code,
    ) {
        Ok(h) => h,
        Err(err) => {
            error!("{err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AdminVerifyOtpResponse {
                    success: false,
                    message: "Internal server error.".to_string(),
                    reset_token: None,
                    remaining_attempts: None,
                }),
            );
        }
    };

    if !constant_time_eq_str(stored_hash, &candidate_hash) {
        let next_attempts = latest_otp.attempts.saturating_add(1);
        let _ = OtpVerifications::update_many()
            .col_expr(
                otp_verifications::Column::Attempts,
                Expr::col(otp_verifications::Column::Attempts).add(1),
            )
            .filter(otp_verifications::Column::Id.eq(latest_otp.id))
            .filter(otp_verifications::Column::Attempts.lt(latest_otp.max_attempts))
            .exec(&state.db)
            .await;

        let remaining = latest_otp.max_attempts.saturating_sub(next_attempts);
        let (status, msg) = if remaining == 0 {
            (
                StatusCode::TOO_MANY_REQUESTS,
                "Maximum attempts reached (3/3). Please request a new verification code.".to_string(),
            )
        } else {
            (
                StatusCode::BAD_REQUEST,
                format!("Incorrect verification code. {remaining} attempt(s) remaining."),
            )
        };

        return (
            status,
            Json(AdminVerifyOtpResponse {
                success: false,
                message: msg,
                reset_token: None,
                remaining_attempts: Some(remaining),
            }),
        );
    }

    let raw_reset_secret = generate_random_secret_hex();
    let reset_token_hash =
        match compute_reset_token_hmac(&state.otp_hmac_secret, latest_otp.id, &raw_reset_secret) {
            Ok(h) => h,
            Err(err) => {
                error!("{err}");
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(AdminVerifyOtpResponse {
                        success: false,
                        message: "Internal server error.".to_string(),
                        reset_token: None,
                        remaining_attempts: None,
                    }),
                );
            }
        };

    let reset_expiry = now + Duration::minutes(OTP_EXPIRY_MINUTES);
    let mut active: otp_verifications::ActiveModel = latest_otp.clone().into();
    active.verified_at = Set(Some(now.into()));
    active.reset_token_hash = Set(Some(reset_token_hash));
    active.expires_at = Set(reset_expiry.into());

    if let Err(err) = active.update(&state.db).await {
        error!("failed to finalize otp verification: {err}");
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AdminVerifyOtpResponse {
                success: false,
                message: "Internal server error.".to_string(),
                reset_token: None,
                remaining_attempts: None,
            }),
        );
    }

    let reset_token = pack_reset_token(latest_otp.id, &raw_reset_secret);
    (
        StatusCode::OK,
        Json(AdminVerifyOtpResponse {
            success: true,
            message: "Verification code confirmed. You may now set a new password.".to_string(),
            reset_token: Some(reset_token),
            remaining_attempts: None,
        }),
    )
}

/// POST /api/admin/auth/reset-password
/// Consumes a single-use HMAC-verified reset token inside a DB transaction,
/// updates `super_admins.password` with Argon2id, and increments `session_version`
/// to invalidate all previously active admin sessions immediately.
pub async fn admin_reset_password(
    State(state): State<AppState>,
    Json(payload): Json<AdminResetPasswordDto>,
) -> (StatusCode, Json<AdminAuthResponse>) {
    if payload.new_password.len() < MIN_PASSWORD_LEN || payload.new_password.len() > MAX_PASSWORD_LEN
    {
        return (
            StatusCode::BAD_REQUEST,
            Json(AdminAuthResponse {
                success: false,
                message: format!(
                    "Password must be between {MIN_PASSWORD_LEN} and {MAX_PASSWORD_LEN} characters."
                ),
                admin: None,
            }),
        );
    }

    let Some((otp_id, raw_secret)) = parse_reset_token(&payload.reset_token) else {
        return (
            StatusCode::BAD_REQUEST,
            Json(AdminAuthResponse {
                success: false,
                message: "Invalid or malformed password reset token.".to_string(),
                admin: None,
            }),
        );
    };

    let otp_row = match OtpVerifications::find_by_id(otp_id).one(&state.db).await {
        Ok(Some(row)) => row,
        Ok(None) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(AdminAuthResponse {
                    success: false,
                    message: "Invalid or expired password reset token.".to_string(),
                    admin: None,
                }),
            );
        }
        Err(err) => {
            error!("database error fetching reset token row: {err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AdminAuthResponse {
                    success: false,
                    message: "Internal server error.".to_string(),
                    admin: None,
                }),
            );
        }
    };

    let now = Utc::now();
    let (Some(admin_id), Some(stored_reset_hash), Some(_)) =
        (otp_row.admin_id, &otp_row.reset_token_hash, otp_row.verified_at)
    else {
        return (
            StatusCode::BAD_REQUEST,
            Json(AdminAuthResponse {
                success: false,
                message: "Invalid or unverified password reset token.".to_string(),
                admin: None,
            }),
        );
    };

    if otp_row.purpose != ADMIN_RESET_PURPOSE
        || otp_row.used_at.is_some()
        || otp_row.expires_at.to_utc() <= now
    {
        return (
            StatusCode::BAD_REQUEST,
            Json(AdminAuthResponse {
                success: false,
                message: "This password reset token has expired or has already been used.".to_string(),
                admin: None,
            }),
        );
    }

    let candidate_hash =
        match compute_reset_token_hmac(&state.otp_hmac_secret, otp_id, raw_secret) {
            Ok(h) => h,
            Err(err) => {
                error!("{err}");
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(AdminAuthResponse {
                        success: false,
                        message: "Internal server error.".to_string(),
                        admin: None,
                    }),
                );
            }
        };

    if !constant_time_eq_str(stored_reset_hash, &candidate_hash) {
        return (
            StatusCode::BAD_REQUEST,
            Json(AdminAuthResponse {
                success: false,
                message: "Invalid password reset token.".to_string(),
                admin: None,
            }),
        );
    }

    let hashed_pw = match hash_password(&payload.new_password) {
        Ok(h) => h,
        Err(err) => {
            error!("argon2 hashing failed during password reset: {err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AdminAuthResponse {
                    success: false,
                    message: "Failed to secure new password.".to_string(),
                    admin: None,
                }),
            );
        }
    };

    let txn = match state.db.begin().await {
        Ok(t) => t,
        Err(err) => {
            error!("failed to start transaction for password reset: {err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AdminAuthResponse {
                    success: false,
                    message: "Internal server error.".to_string(),
                    admin: None,
                }),
            );
        }
    };

    // Atomic single-use claim prevents concurrent replay
    let claim_result = OtpVerifications::update_many()
        .col_expr(otp_verifications::Column::UsedAt, Expr::value(Some(now)))
        .filter(otp_verifications::Column::Id.eq(otp_id))
        .filter(otp_verifications::Column::UsedAt.is_null())
        .exec(&txn)
        .await;

    match claim_result {
        Ok(res) if res.rows_affected == 1 => {}
        _ => {
            let _ = txn.rollback().await;
            return (
                StatusCode::BAD_REQUEST,
                Json(AdminAuthResponse {
                    success: false,
                    message: "This password reset token has already been used.".to_string(),
                    admin: None,
                }),
            );
        }
    }

    let admin_model = match SuperAdmins::find_by_id(admin_id).one(&txn).await {
        Ok(Some(a)) => a,
        _ => {
            let _ = txn.rollback().await;
            return (
                StatusCode::NOT_FOUND,
                Json(AdminAuthResponse {
                    success: false,
                    message: "Admin account not found.".to_string(),
                    admin: None,
                }),
            );
        }
    };

    let mut active_admin: super_admins::ActiveModel = admin_model.clone().into();
    active_admin.password = Set(hashed_pw);
    active_admin.session_version = Set(admin_model.session_version.saturating_add(1));
    active_admin.updated_at = Set(now.into());

    if let Err(err) = active_admin.update(&txn).await {
        let _ = txn.rollback().await;
        error!("failed to update super_admin password: {err}");
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AdminAuthResponse {
                success: false,
                message: "Failed to update password.".to_string(),
                admin: None,
            }),
        );
    }

    let _ = OtpVerifications::delete_many()
        .filter(otp_verifications::Column::AdminId.eq(admin_id))
        .filter(otp_verifications::Column::Purpose.eq(ADMIN_RESET_PURPOSE))
        .filter(otp_verifications::Column::Id.ne(otp_id))
        .exec(&txn)
        .await;

    if let Err(err) = txn.commit().await {
        error!("failed to commit password reset transaction: {err}");
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AdminAuthResponse {
                success: false,
                message: "Internal server error.".to_string(),
                admin: None,
            }),
        );
    }

    info!("super admin password reset completed and sessions revoked: id={admin_id}");
    (
        StatusCode::OK,
        Json(AdminAuthResponse {
            success: true,
            message: "Password reset successful. Sign in with your new password.".to_string(),
            admin: None,
        }),
    )
}
