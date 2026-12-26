use std::sync::{Arc, OnceLock};
use async_graphql::dynamic::Schema;
use axum::{
    extract::{Extension, Query, State},
    http::StatusCode,
    response::Redirect,
    Json,
};
use chrono::{Duration, Utc};
use oauth2::{
    basic::BasicClient, AuthUrl, AuthorizationCode, ClientId, ClientSecret, CsrfToken,
    PkceCodeChallenge, PkceCodeVerifier, RedirectUrl, Scope, TokenResponse, TokenUrl,
};
use sea_orm::{
    sea_query::Expr, ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter,
    QueryOrder, Set, TransactionTrait,
};
use serde::Deserialize;
use tower_sessions::Session;
use tracing::{error, info, warn};
use uuid::Uuid;

use crate::{
    dtos::serial::{
        AuthResponse, GoogleUserInfo, SignInDto, SignUpDto, StorefrontConfigDto,
        UserForgotPasswordDto, UserForgotPasswordResponse, UserResetPasswordDto, UserResponseDto,
        UserVerifyOtpDto, UserVerifyOtpResponse,
    },
    entities::{
        otp_verifications,
        prelude::{OtpVerifications, SiteSettings},
        site_settings, users as user,
    },
    handlers::middleware::{
        SessionUser, SESSION_OAUTH_CSRF_KEY, SESSION_OAUTH_NEXT_KEY, SESSION_OAUTH_PKCE_KEY,
        SESSION_USER_ID_KEY,
    },
    utils::{
        auth_utils::{hash_password, verify_password},
        db_errors::map_db_error,
        email_utils::{send_customer_otp_email, SmtpConfig},
        otp_utils::{
            compute_otp_hmac, compute_reset_token_hmac, constant_time_eq_str, generate_otp_code,
            generate_random_secret_hex, pack_reset_token, parse_reset_token, USER_RESET_PURPOSE,
        },
    },
};

const OTP_EXPIRY_MINUTES: i64 = 10;
const OTP_MAX_ATTEMPTS: i32 = 3;
const OTP_RESEND_COOLDOWN_SECS: i64 = 60;
const MIN_PASSWORD_LEN: usize = 8;
const MAX_PASSWORD_LEN: usize = 128;

#[derive(Clone)]
pub struct AppState {
    pub db: DatabaseConnection,
    pub oauth_client: Arc<BasicClient>,
    pub admin_oauth_client: Arc<BasicClient>,
    /// Secret for SeaORM Pro admin JWTs (storefront + custom /console admin use session + HttpOnly cookies)
    pub jwt_secret: String,
    /// Keyed HMAC-SHA256 secret for OTP & password-reset token digests
    pub otp_hmac_secret: String,
    /// Redirect base URL for custom admin panel after Google OAuth (e.g. "/console" or "http://localhost:5173/console")
    pub admin_panel_url: String,
    /// Redirect base URL for the Next.js storefront after customer Google OAuth (e.g. "http://localhost:3001")
    pub storefront_url: String,
    /// Optional Google SMTP configuration for sending password-reset OTP emails
    pub smtp_config: Option<SmtpConfig>,
    pub graphql_schema: Arc<Schema>,
}

fn dummy_password_hash() -> &'static str {
    static HASH: OnceLock<String> = OnceLock::new();
    HASH.get_or_init(|| {
        hash_password("lunara-storefront-dummy-timing-guard-never-matches")
            .expect("failed to compute dummy argon2 hash")
    })
}

fn is_valid_email(raw: &str) -> bool {
    let s = raw.trim();
    if s.len() < 5 || s.len() > 254 || s.contains(' ') {
        return false;
    }
    match s.split_once('@') {
        Some((local, domain)) => !local.is_empty() && domain.contains('.') && !domain.ends_with('.'),
        None => false,
    }
}

fn sanitize_next_path(raw: Option<&str>) -> String {
    match raw.map(str::trim) {
        Some(p) if p.starts_with('/') && !p.starts_with("//") && !p.contains('\\') => p.to_string(),
        _ => "/account".to_string(),
    }
}

fn validate_strong_password(pw: &str) -> Result<(), &'static str> {
    if pw.chars().count() < MIN_PASSWORD_LEN {
        return Err("Password must be at least 8 characters long.");
    }
    if pw.chars().count() > MAX_PASSWORD_LEN {
        return Err("Password must be 128 characters or fewer.");
    }
    if !pw.chars().any(|c| c.is_ascii_uppercase()) {
        return Err("Password must include at least one uppercase letter.");
    }
    if !pw.chars().any(|c| c.is_ascii_digit()) {
        return Err("Password must include at least one number.");
    }
    Ok(())
}

fn user_to_dto(u: user::Model) -> UserResponseDto {
    let auth_provider = if u.google_id.is_some() {
        "google".to_string()
    } else {
        "email".to_string()
    };
    UserResponseDto {
        id: u.id,
        username: u.username,
        email: u.email,
        phone: u.phone,
        avatar_url: u.avatar_url,
        gender: u.gender,
        auth_provider,
        created_at: Some(u.created_at.to_utc()),
    }
}

async fn establish_user_session(session: &Session, user_id: Uuid) -> Result<(), String> {
    session
        .cycle_id()
        .await
        .map_err(|e| format!("failed to rotate session id: {e}"))?;
    session
        .insert(SESSION_USER_ID_KEY, user_id)
        .await
        .map_err(|e| format!("failed to persist user session: {e}"))?;
    Ok(())
}

pub fn create_oauth_client() -> BasicClient {
    let client_id = ClientId::new(
        std::env::var("GOOGLE_CLIENT_ID").unwrap_or_else(|_| "your-google-client-id".to_string()),
    );
    let client_secret = ClientSecret::new(
        std::env::var("GOOGLE_CLIENT_SECRET")
            .unwrap_or_else(|_| "your-google-client-secret".to_string()),
    );
    let auth_url = AuthUrl::new("https://accounts.google.com/o/oauth2/v2/auth".to_string())
        .expect("Invalid authorization endpoint URL");
    let token_url = TokenUrl::new("https://oauth2.googleapis.com/token".to_string())
        .expect("Invalid token endpoint URL");

    let redirect_url = std::env::var("GOOGLE_REDIRECT_URL")
        .unwrap_or_else(|_| "http://localhost:3000/api/auth/google/callback".to_string());

    BasicClient::new(client_id, Some(client_secret), auth_url, Some(token_url))
        .set_redirect_uri(RedirectUrl::new(redirect_url).expect("Invalid redirect URL"))
}

pub fn create_admin_oauth_client() -> BasicClient {
    let client_id = ClientId::new(
        std::env::var("GOOGLE_CLIENT_ID").unwrap_or_else(|_| "your-google-client-id".to_string()),
    );
    let client_secret = ClientSecret::new(
        std::env::var("GOOGLE_CLIENT_SECRET")
            .unwrap_or_else(|_| "your-google-client-secret".to_string()),
    );
    let auth_url = AuthUrl::new("https://accounts.google.com/o/oauth2/v2/auth".to_string())
        .expect("Invalid authorization endpoint URL");
    let token_url = TokenUrl::new("https://oauth2.googleapis.com/token".to_string())
        .expect("Invalid token endpoint URL");

    let redirect_url = std::env::var("GOOGLE_ADMIN_REDIRECT_URL")
        .unwrap_or_else(|_| "http://localhost:3000/api/admin/auth/google/callback".to_string());

    BasicClient::new(client_id, Some(client_secret), auth_url, Some(token_url))
        .set_redirect_uri(RedirectUrl::new(redirect_url).expect("Invalid admin redirect URL"))
}

/// POST /api/auth/signup
pub async fn signup(
    session: Session,
    State(state): State<AppState>,
    Json(payload): Json<SignUpDto>,
) -> (StatusCode, Json<AuthResponse>) {
    let username = payload.username.trim().to_string();
    let email = payload.email.trim().to_ascii_lowercase();
    let phone = payload
        .phone
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let gender = payload
        .gender
        .map(|s| s.trim().to_ascii_uppercase())
        .filter(|s| !s.is_empty());

    if username.chars().count() < 2 || username.chars().count() > 80 {
        return (
            StatusCode::BAD_REQUEST,
            Json(AuthResponse {
                success: false,
                message: "Full name must be between 2 and 80 characters.".to_string(),
                user: None,
            }),
        );
    }
    if !is_valid_email(&email) {
        return (
            StatusCode::BAD_REQUEST,
            Json(AuthResponse {
                success: false,
                message: "Please enter a valid email address.".to_string(),
                user: None,
            }),
        );
    }
    if let Err(msg) = validate_strong_password(&payload.password) {
        return (
            StatusCode::BAD_REQUEST,
            Json(AuthResponse {
                success: false,
                message: msg.to_string(),
                user: None,
            }),
        );
    }
    if let Some(ref g) = gender {
        if !matches!(g.as_str(), "FEMALE" | "MALE" | "OTHER") {
            return (
                StatusCode::BAD_REQUEST,
                Json(AuthResponse {
                    success: false,
                    message: "Style preference must be FEMALE, MALE, or OTHER.".to_string(),
                    user: None,
                }),
            );
        }
    }

    let existing_user = user::Entity::find()
        .filter(
            user::Column::Email
                .eq(&email)
                .or(user::Column::Username.eq(&username)),
        )
        .one(&state.db)
        .await;

    match existing_user {
        Ok(Some(u)) => {
            let msg = if u.email == email {
                "An account with this email address already exists. Please sign in."
            } else {
                "This name is already registered. Try adding a surname or signing in."
            };
            return (
                StatusCode::CONFLICT,
                Json(AuthResponse {
                    success: false,
                    message: msg.to_string(),
                    user: None,
                }),
            );
        }
        Err(err) => {
            let (_, body) = map_db_error(err, "checking account availability", false);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthResponse {
                    success: false,
                    message: body.message.clone(),
                    user: None,
                }),
            );
        }
        Ok(None) => {}
    }

    let hashed_pw = match hash_password(&payload.password) {
        Ok(h) => h,
        Err(err) => {
            error!("Failed to hash password: {:?}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthResponse {
                    success: false,
                    message: "Failed to secure password.".to_string(),
                    user: None,
                }),
            );
        }
    };

    let now = Utc::now().into();
    let new_user = user::ActiveModel {
        id: Set(Uuid::new_v4()),
        username: Set(username),
        email: Set(email),
        password: Set(Some(hashed_pw)),
        phone: Set(phone),
        google_id: Set(None),
        avatar_url: Set(None),
        gender: Set(gender),
        role: Set("customer".to_string()),
        is_active: Set(true),
        deactivated_at: Set(None),
        created_at: Set(now),
        updated_at: Set(now),
    };

    let inserted = match new_user.insert(&state.db).await {
        Ok(u) => u,
        Err(err) => {
            let (status, body) = map_db_error(err, "creating account", false);
            return (
                status,
                Json(AuthResponse {
                    success: false,
                    message: body.message.clone(),
                    user: None,
                }),
            );
        }
    };

    if let Err(err) = establish_user_session(&session, inserted.id).await {
        error!("{err}");
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AuthResponse {
                success: false,
                message: "Account created, but failed to start session. Please sign in.".to_string(),
                user: None,
            }),
        );
    }

    let user_dto = user_to_dto(inserted);
    info!("User signed up successfully: {}", user_dto.email);
    (
        StatusCode::CREATED,
        Json(AuthResponse {
            success: true,
            message: "Welcome to Lunara Fashion! Your account is ready.".to_string(),
            user: Some(user_dto),
        }),
    )
}

/// POST /api/auth/signin
pub async fn signin(
    session: Session,
    State(state): State<AppState>,
    Json(payload): Json<SignInDto>,
) -> (StatusCode, Json<AuthResponse>) {
    let identifier = payload.email.trim();
    let identifier_lower = identifier.to_ascii_lowercase();
    if identifier.is_empty() || payload.password.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(AuthResponse {
                success: false,
                message: "Email and password cannot be empty.".to_string(),
                user: None,
            }),
        );
    }

    let user_record = match user::Entity::find()
        .filter(
            user::Column::Email
                .eq(&identifier_lower)
                .or(user::Column::Username.eq(identifier)),
        )
        .one(&state.db)
        .await
    {
        Ok(Some(u)) => u,
        Ok(None) => {
            let _ = verify_password(&payload.password, dummy_password_hash());
            warn!("Signin failed: User not found");
            return (
                StatusCode::UNAUTHORIZED,
                Json(AuthResponse {
                    success: false,
                    message: "Invalid email or password.".to_string(),
                    user: None,
                }),
            );
        }
        Err(err) => {
            error!("Database error during signin: {:?}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthResponse {
                    success: false,
                    message: "Internal server error.".to_string(),
                    user: None,
                }),
            );
        }
    };

    if !user_record.is_active {
        return (
            StatusCode::FORBIDDEN,
            Json(AuthResponse {
                success: false,
                message: "This account has been deactivated. Please contact Lunara support.".to_string(),
                user: None,
            }),
        );
    }

    let Some(password_hash) = &user_record.password else {
        return (
            StatusCode::BAD_REQUEST,
            Json(AuthResponse {
                success: false,
                message: "This account was created using Google Sign-In. Please click Continue with Google.".to_string(),
                user: None,
            }),
        );
    };

    let is_valid = match verify_password(&payload.password, password_hash) {
        Ok(valid) => valid,
        Err(err) => {
            error!("Password verification internal error: {:?}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthResponse {
                    success: false,
                    message: "Authentication verification error.".to_string(),
                    user: None,
                }),
            );
        }
    };

    if !is_valid {
        warn!("Signin failed: Password mismatch for user id={}", user_record.id);
        return (
            StatusCode::UNAUTHORIZED,
            Json(AuthResponse {
                success: false,
                message: "Invalid email or password.".to_string(),
                user: None,
            }),
        );
    }

    if let Err(err) = establish_user_session(&session, user_record.id).await {
        error!("{err}");
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AuthResponse {
                success: false,
                message: "Failed to create session.".to_string(),
                user: None,
            }),
        );
    }

    let user_dto = user_to_dto(user_record);
    info!("User logged in successfully: {}", user_dto.email);
    (
        StatusCode::OK,
        Json(AuthResponse {
            success: true,
            message: "Signed in successfully.".to_string(),
            user: Some(user_dto),
        }),
    )
}

/// POST /api/auth/logout
pub async fn logout(session: Session) -> (StatusCode, Json<AuthResponse>) {
    if let Err(err) = session.flush().await {
        error!("Failed to flush session during logout: {:?}", err);
    }
    (
        StatusCode::OK,
        Json(AuthResponse {
            success: true,
            message: "Signed out successfully.".to_string(),
            user: None,
        }),
    )
}

#[derive(Deserialize)]
pub struct GoogleStartQuery {
    pub next: Option<String>,
}

/// GET /api/auth/google — Starts Google OAuth 2.0 flow with PKCE S256 + CSRF state
pub async fn google_login(
    session: Session,
    State(state): State<AppState>,
    Query(query): Query<GoogleStartQuery>,
) -> Redirect {
    let (pkce_challenge, pkce_verifier) = PkceCodeChallenge::new_random_sha256();
    let (auth_url, csrf_token) = state
        .oauth_client
        .authorize_url(CsrfToken::new_random)
        .add_scope(Scope::new("openid".to_string()))
        .add_scope(Scope::new("email".to_string()))
        .add_scope(Scope::new("profile".to_string()))
        .add_extra_param("prompt", "select_account")
        .set_pkce_challenge(pkce_challenge)
        .url();

    let next_path = sanitize_next_path(query.next.as_deref());
    let _ = session
        .insert(SESSION_OAUTH_CSRF_KEY, csrf_token.secret().to_string())
        .await;
    let _ = session
        .insert(SESSION_OAUTH_PKCE_KEY, pkce_verifier.secret().to_string())
        .await;
    let _ = session.insert(SESSION_OAUTH_NEXT_KEY, next_path).await;

    Redirect::temporary(auth_url.as_str())
}

#[derive(Deserialize)]
pub struct AuthCallbackQuery {
    pub code: Option<String>,
    pub state: Option<String>,
    pub error: Option<String>,
}

/// GET /api/auth/google/callback — Completes OAuth, creates/links customer, and redirects to storefront
pub async fn google_callback(
    session: Session,
    State(state): State<AppState>,
    Query(query): Query<AuthCallbackQuery>,
) -> Redirect {
    let storefront_base = state.storefront_url.trim_end_matches('/');
    let err_redirect = |code: &str| {
        Redirect::temporary(&format!("{storefront_base}/login?oauth_error={code}"))
    };

    if query.error.is_some() {
        return err_redirect("google_denied");
    }

    let expected_state: Option<String> = session
        .remove(SESSION_OAUTH_CSRF_KEY)
        .await
        .unwrap_or(None);
    let pkce_verifier_secret: Option<String> = session
        .remove(SESSION_OAUTH_PKCE_KEY)
        .await
        .unwrap_or(None);
    let next_path: String = session
        .remove::<String>(SESSION_OAUTH_NEXT_KEY)
        .await
        .unwrap_or(None)
        .map(|s| sanitize_next_path(Some(&s)))
        .unwrap_or_else(|| "/account".to_string());

    let (Some(expected), Some(received), Some(code), Some(verifier)) = (
        expected_state,
        query.state.as_deref(),
        query.code,
        pkce_verifier_secret,
    ) else {
        warn!("Google OAuth callback missing state, pkce, or code");
        return err_redirect("invalid_state");
    };

    if !constant_time_eq_str(&expected, received) {
        warn!("Google OAuth CSRF state mismatch");
        return err_redirect("invalid_state");
    }

    let token_result = match state
        .oauth_client
        .exchange_code(AuthorizationCode::new(code))
        .set_pkce_verifier(PkceCodeVerifier::new(verifier))
        .request_async(oauth2::reqwest::async_http_client)
        .await
    {
        Ok(tr) => tr,
        Err(err) => {
            error!("Failed to exchange Google OAuth code: {:?}", err);
            return err_redirect("exchange_failed");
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
        Ok(res) => res,
        Err(err) => {
            error!("Failed to fetch userinfo from Google: {:?}", err);
            return err_redirect("userinfo_failed");
        }
    };

    let google_user = match user_info_resp.json::<GoogleUserInfo>().await {
        Ok(info) => info,
        Err(err) => {
            error!("Failed to parse Google userinfo response: {:?}", err);
            return err_redirect("userinfo_failed");
        }
    };

    if google_user.verified_email != Some(true) {
        warn!("Google OAuth rejected unverified email");
        return err_redirect("email_unverified");
    }

    let email_lower = google_user.email.trim().to_ascii_lowercase();
    let existing_user = user::Entity::find()
        .filter(
            user::Column::GoogleId
                .eq(&google_user.id)
                .or(user::Column::Email.eq(&email_lower)),
        )
        .one(&state.db)
        .await;

    let target_user = match existing_user {
        Ok(Some(u)) => {
            if !u.is_active {
                return err_redirect("account_disabled");
            }
            let mut active: user::ActiveModel = u.clone().into();
            let mut changed = false;

            if u.google_id.is_none() {
                active.google_id = Set(Some(google_user.id.clone()));
                changed = true;
            }
            if u.avatar_url.is_none() && google_user.picture.is_some() {
                active.avatar_url = Set(google_user.picture.clone());
                changed = true;
            }
            if changed {
                active.updated_at = Set(Utc::now().into());
                active.update(&state.db).await.unwrap_or(u)
            } else {
                u
            }
        }
        Ok(None) => {
            let base_name = google_user
                .name
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| email_lower.split('@').next().unwrap_or("member"))
                .chars()
                .map(|c| if c.is_alphanumeric() || c == ' ' || c == '_' { c } else { '_' })
                .collect::<String>()
                .trim()
                .to_string();

            let mut candidate = if base_name.len() >= 2 {
                base_name
            } else {
                "Lunara Member".to_string()
            };

            let username_taken = user::Entity::find()
                .filter(user::Column::Username.eq(&candidate))
                .one(&state.db)
                .await
                .ok()
                .flatten()
                .is_some();
            if username_taken {
                let suffix = &Uuid::new_v4().simple().to_string()[..6];
                candidate = format!("{candidate}_{suffix}");
            }

            let now = Utc::now().into();
            let new_user = user::ActiveModel {
                id: Set(Uuid::new_v4()),
                username: Set(candidate),
                email: Set(email_lower),
                password: Set(None),
                phone: Set(None),
                google_id: Set(Some(google_user.id)),
                avatar_url: Set(google_user.picture),
                gender: Set(None),
                role: Set("customer".to_string()),
                is_active: Set(true),
                deactivated_at: Set(None),
                created_at: Set(now),
                updated_at: Set(now),
            };

            match new_user.insert(&state.db).await {
                Ok(inserted) => inserted,
                Err(err) => {
                    error!("Failed to register Google OAuth user: {:?}", err);
                    return err_redirect("account_error");
                }
            }
        }
        Err(err) => {
            error!("Database error during Google OAuth lookup: {:?}", err);
            return err_redirect("server_error");
        }
    };

    if let Err(err) = establish_user_session(&session, target_user.id).await {
        error!("{err}");
        return err_redirect("session_error");
    }

    info!("Customer signed in via Google OAuth: id={}", target_user.id);
    Redirect::temporary(&format!("{storefront_base}{next_path}"))
}

/// POST /api/auth/forgot-password
/// Privacy-preserving customer password reset OTP endpoint (HMAC-SHA256 + anti-enumeration).
pub async fn user_forgot_password(
    State(state): State<AppState>,
    Json(payload): Json<UserForgotPasswordDto>,
) -> (StatusCode, Json<UserForgotPasswordResponse>) {
    let email_lower = payload.email.trim().to_ascii_lowercase();
    if !is_valid_email(&email_lower) {
        return (
            StatusCode::BAD_REQUEST,
            Json(UserForgotPasswordResponse {
                success: false,
                message: "Please enter a valid email address.".to_string(),
                cooldown_seconds: 0,
            }),
        );
    }

    let generic_ok = (
        StatusCode::OK,
        Json(UserForgotPasswordResponse {
            success: true,
            message: "If an account with that email exists, a 6-digit verification code has been sent.".to_string(),
            cooldown_seconds: OTP_RESEND_COOLDOWN_SECS as u64,
        }),
    );

    let maybe_user = user::Entity::find()
        .filter(user::Column::Email.eq(&email_lower))
        .one(&state.db)
        .await
        .ok()
        .flatten();

    let Some(target) = maybe_user else {
        return generic_ok;
    };
    if !target.is_active || target.password.is_none() {
        // Deactivated or Google-OAuth-only accounts receive the same generic response (anti-enumeration).
        return generic_ok;
    }

    // Cooldown guard against email flooding
    if let Ok(Some(latest)) = OtpVerifications::find()
        .filter(otp_verifications::Column::Email.eq(&email_lower))
        .filter(otp_verifications::Column::Purpose.eq(USER_RESET_PURPOSE))
        .order_by_desc(otp_verifications::Column::CreatedAt)
        .one(&state.db)
        .await
    {
        let elapsed = Utc::now()
            .signed_duration_since(latest.created_at.to_utc())
            .num_seconds();
        if elapsed < OTP_RESEND_COOLDOWN_SECS {
            return generic_ok;
        }
    }

    let now = Utc::now();
    let otp_id = Uuid::new_v4();
    let otp_code = generate_otp_code();
    let Ok(otp_hash) = compute_otp_hmac(
        &state.otp_hmac_secret,
        otp_id,
        USER_RESET_PURPOSE,
        &email_lower,
        &otp_code,
    ) else {
        error!("failed to compute customer otp hmac");
        return generic_ok;
    };

    // Invalidate older unused reset OTPs for this email
    let _ = OtpVerifications::update_many()
        .col_expr(otp_verifications::Column::UsedAt, Expr::value(Some(now)))
        .filter(otp_verifications::Column::Email.eq(&email_lower))
        .filter(otp_verifications::Column::Purpose.eq(USER_RESET_PURPOSE))
        .filter(otp_verifications::Column::UsedAt.is_null())
        .exec(&state.db)
        .await;

    let row = otp_verifications::ActiveModel {
        id: Set(otp_id),
        user_id: Set(Some(target.id)),
        admin_id: Set(None),
        email: Set(email_lower.clone()),
        purpose: Set(USER_RESET_PURPOSE.to_string()),
        otp_hash: Set(Some(otp_hash)),
        reset_token_hash: Set(None),
        expires_at: Set((now + Duration::minutes(OTP_EXPIRY_MINUTES)).into()),
        attempts: Set(0),
        max_attempts: Set(OTP_MAX_ATTEMPTS),
        verified_at: Set(None),
        used_at: Set(None),
        created_at: Set(now.into()),
    };

    if let Err(err) = row.insert(&state.db).await {
        error!("failed to persist customer otp row: {err}");
        return generic_ok;
    }

    let dev_log = std::env::var("OTP_DEV_CONSOLE_LOG")
        .map(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "true" | "1" | "yes"))
        .unwrap_or(false)
        && std::env::var("APP_ENV").unwrap_or_default() != "production";

    if dev_log {
        info!("[DEV ONLY] Customer password reset OTP for {email_lower}: {otp_code}");
    }

    if let Some(ref smtp) = state.smtp_config {
        if let Err(err) =
            send_customer_otp_email(smtp, &email_lower, &target.username, &otp_code, OTP_EXPIRY_MINUTES).await
        {
            error!("failed to send customer reset otp email: {err}");
        }
    } else if !dev_log {
        warn!("SMTP not configured; customer reset OTP generated but email was not sent");
    }

    generic_ok
}

/// POST /api/auth/verify-otp
pub async fn user_verify_otp(
    State(state): State<AppState>,
    Json(payload): Json<UserVerifyOtpDto>,
) -> (StatusCode, Json<UserVerifyOtpResponse>) {
    let email_lower = payload.email.trim().to_ascii_lowercase();
    let otp_code = payload.otp.trim();
    if !is_valid_email(&email_lower)
        || otp_code.len() != 6
        || !otp_code.bytes().all(|b| b.is_ascii_digit())
    {
        return (
            StatusCode::BAD_REQUEST,
            Json(UserVerifyOtpResponse {
                success: false,
                message: "Enter a valid email and 6-digit verification code.".to_string(),
                reset_token: None,
                remaining_attempts: None,
            }),
        );
    }

    let txn = match state.db.begin().await {
        Ok(t) => t,
        Err(err) => {
            error!("failed starting otp verify txn: {err}");
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(UserVerifyOtpResponse {
                    success: false,
                    message: "Database error verifying code.".to_string(),
                    reset_token: None,
                    remaining_attempts: None,
                }),
            );
        }
    };

    let row_opt = OtpVerifications::find()
        .filter(otp_verifications::Column::Email.eq(&email_lower))
        .filter(otp_verifications::Column::Purpose.eq(USER_RESET_PURPOSE))
        .filter(otp_verifications::Column::UsedAt.is_null())
        .filter(otp_verifications::Column::VerifiedAt.is_null())
        .order_by_desc(otp_verifications::Column::CreatedAt)
        .one(&txn)
        .await
        .ok()
        .flatten();

    let Some(row) = row_opt else {
        return (
            StatusCode::BAD_REQUEST,
            Json(UserVerifyOtpResponse {
                success: false,
                message: "No active verification code found. Request a new code.".to_string(),
                reset_token: None,
                remaining_attempts: Some(0),
            }),
        );
    };

    let now = Utc::now();
    if now > row.expires_at.to_utc() {
        return (
            StatusCode::BAD_REQUEST,
            Json(UserVerifyOtpResponse {
                success: false,
                message: "This verification code has expired. Request a new code.".to_string(),
                reset_token: None,
                remaining_attempts: Some(0),
            }),
        );
    }

    if row.attempts >= row.max_attempts {
        return (
            StatusCode::TOO_MANY_REQUESTS,
            Json(UserVerifyOtpResponse {
                success: false,
                message: "Maximum verification attempts reached. Request a new code.".to_string(),
                reset_token: None,
                remaining_attempts: Some(0),
            }),
        );
    }

    let computed = match compute_otp_hmac(
        &state.otp_hmac_secret,
        row.id,
        USER_RESET_PURPOSE,
        &email_lower,
        otp_code,
    ) {
        Ok(h) => h,
        Err(_) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(UserVerifyOtpResponse {
                    success: false,
                    message: "Internal verification error.".to_string(),
                    reset_token: None,
                    remaining_attempts: None,
                }),
            );
        }
    };

    let matches = row
        .otp_hash
        .as_deref()
        .is_some_and(|stored| constant_time_eq_str(stored, &computed));

    if !matches {
        let next_attempts = row.attempts.saturating_add(1);
        let remaining = row.max_attempts.saturating_sub(next_attempts);
        let mut active: otp_verifications::ActiveModel = row.into();
        active.attempts = Set(next_attempts);
        if remaining == 0 {
            active.used_at = Set(Some(now.into()));
        }
        let _ = active.update(&txn).await;
        let _ = txn.commit().await;

        return (
            if remaining == 0 { StatusCode::TOO_MANY_REQUESTS } else { StatusCode::BAD_REQUEST },
            Json(UserVerifyOtpResponse {
                success: false,
                message: if remaining == 0 {
                    "Too many incorrect attempts. Please request a new code.".to_string()
                } else {
                    format!("Incorrect code. {remaining} attempt(s) remaining.")
                },
                reset_token: None,
                remaining_attempts: Some(remaining),
            }),
        );
    }

    let raw_secret = generate_random_secret_hex();
    let Ok(reset_hash) = compute_reset_token_hmac(&state.otp_hmac_secret, row.id, &raw_secret)
    else {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(UserVerifyOtpResponse {
                success: false,
                message: "Internal error generating reset token.".to_string(),
                reset_token: None,
                remaining_attempts: None,
            }),
        );
    };

    let packed_token = pack_reset_token(row.id, &raw_secret);
    let mut active: otp_verifications::ActiveModel = row.into();
    active.verified_at = Set(Some(now.into()));
    active.reset_token_hash = Set(Some(reset_hash));
    active.expires_at = Set((now + Duration::minutes(10)).into());
    if active.update(&txn).await.is_err() || txn.commit().await.is_err() {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(UserVerifyOtpResponse {
                success: false,
                message: "Failed to finalize code verification.".to_string(),
                reset_token: None,
                remaining_attempts: None,
            }),
        );
    }

    (
        StatusCode::OK,
        Json(UserVerifyOtpResponse {
            success: true,
            message: "Code verified. Choose a new password.".to_string(),
            reset_token: Some(packed_token),
            remaining_attempts: None,
        }),
    )
}

/// POST /api/auth/reset-password
pub async fn user_reset_password(
    session: Session,
    State(state): State<AppState>,
    Json(payload): Json<UserResetPasswordDto>,
) -> (StatusCode, Json<AuthResponse>) {
    if let Err(msg) = validate_strong_password(&payload.new_password) {
        return (
            StatusCode::BAD_REQUEST,
            Json(AuthResponse {
                success: false,
                message: msg.to_string(),
                user: None,
            }),
        );
    }

    let Some((otp_id, raw_secret)) = parse_reset_token(&payload.reset_token) else {
        return (
            StatusCode::BAD_REQUEST,
            Json(AuthResponse {
                success: false,
                message: "Invalid or malformed reset token.".to_string(),
                user: None,
            }),
        );
    };

    let expected_hash = match compute_reset_token_hmac(&state.otp_hmac_secret, otp_id, raw_secret) {
        Ok(h) => h,
        Err(_) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthResponse {
                    success: false,
                    message: "Internal error verifying reset token.".to_string(),
                    user: None,
                }),
            );
        }
    };

    let txn = match state.db.begin().await {
        Ok(t) => t,
        Err(_) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthResponse {
                    success: false,
                    message: "Database error.".to_string(),
                    user: None,
                }),
            );
        }
    };

    let row_opt = OtpVerifications::find_by_id(otp_id)
        .filter(otp_verifications::Column::Purpose.eq(USER_RESET_PURPOSE))
        .one(&txn)
        .await
        .ok()
        .flatten();

    let Some(row) = row_opt else {
        return (
            StatusCode::BAD_REQUEST,
            Json(AuthResponse {
                success: false,
                message: "Reset session expired or invalid.".to_string(),
                user: None,
            }),
        );
    };

    let now = Utc::now();
    if row.used_at.is_some()
        || row.verified_at.is_none()
        || now > row.expires_at.to_utc()
        || !row
            .reset_token_hash
            .as_deref()
            .is_some_and(|stored| constant_time_eq_str(stored, &expected_hash))
    {
        return (
            StatusCode::BAD_REQUEST,
            Json(AuthResponse {
                success: false,
                message: "Reset token is invalid or has expired. Please start again.".to_string(),
                user: None,
            }),
        );
    }

    let Some(user_id) = row.user_id else {
        return (
            StatusCode::BAD_REQUEST,
            Json(AuthResponse {
                success: false,
                message: "Reset token is not linked to a customer account.".to_string(),
                user: None,
            }),
        );
    };

    let target_user = match user::Entity::find_by_id(user_id).one(&txn).await {
        Ok(Some(u)) => u,
        _ => {
            return (
                StatusCode::NOT_FOUND,
                Json(AuthResponse {
                    success: false,
                    message: "Customer account not found.".to_string(),
                    user: None,
                }),
            );
        }
    };

    let Ok(hashed_pw) = hash_password(&payload.new_password) else {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AuthResponse {
                success: false,
                message: "Failed to hash new password.".to_string(),
                user: None,
            }),
        );
    };

    let mut active_user: user::ActiveModel = target_user.into();
    active_user.password = Set(Some(hashed_pw));
    active_user.updated_at = Set(now.into());
    if active_user.update(&txn).await.is_err() {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AuthResponse {
                success: false,
                message: "Failed to update account password.".to_string(),
                user: None,
            }),
        );
    }

    let mut active_otp: otp_verifications::ActiveModel = row.into();
    active_otp.used_at = Set(Some(now.into()));
    if active_otp.update(&txn).await.is_err() || txn.commit().await.is_err() {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AuthResponse {
                success: false,
                message: "Failed to finalize password reset.".to_string(),
                user: None,
            }),
        );
    }

    let _ = session.flush().await;
    (
        StatusCode::OK,
        Json(AuthResponse {
            success: true,
            message: "Your password has been updated. Please sign in with your new password.".to_string(),
            user: None,
        }),
    )
}

/// GET /api/auth/me (protected by `auth_guard`)
pub async fn me(
    State(state): State<AppState>,
    Extension(current_user): Extension<SessionUser>,
) -> (StatusCode, Json<AuthResponse>) {
    let user_record = match user::Entity::find_by_id(current_user.id)
        .one(&state.db)
        .await
    {
        Ok(Some(u)) => u,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(AuthResponse {
                    success: false,
                    message: "User not found.".to_string(),
                    user: None,
                }),
            );
        }
        Err(err) => {
            error!("Database error fetching user {}: {:?}", current_user.id, err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthResponse {
                    success: false,
                    message: "Internal server error.".to_string(),
                    user: None,
                }),
            );
        }
    };

    (
        StatusCode::OK,
        Json(AuthResponse {
            success: true,
            message: "Current user profile fetched successfully.".to_string(),
            user: Some(user_to_dto(user_record)),
        }),
    )
}

/// GET /api/storefront/config — Public boutique branding & maintenance status
pub async fn get_storefront_config(State(state): State<AppState>) -> Json<StorefrontConfigDto> {
    let row = SiteSettings::find()
        .order_by_asc(site_settings::Column::Id)
        .one(&state.db)
        .await
        .ok()
        .flatten();

    match row {
        Some(s) => Json(StorefrontConfigDto {
            site_name: s.site_name,
            store_tagline: s.store_tagline,
            logo_url: s.logo_url,
            favicon_url: s.favicon_url,
            support_email: s.support_email,
            support_phone: s.support_phone,
            under_maintenance: s.under_maintenance,
            maintenance_message: s.maintenance_message,
        }),
        None => Json(StorefrontConfigDto {
            site_name: "Lunara Fashion".to_string(),
            store_tagline: Some("Woven Elegance, Cut For You".to_string()),
            logo_url: Some("/uploads/lunara_logo.jpg".to_string()),
            favicon_url: None,
            support_email: Some("support@lunarafashion.in".to_string()),
            support_phone: None,
            under_maintenance: false,
            maintenance_message: None,
        }),
    }
}
