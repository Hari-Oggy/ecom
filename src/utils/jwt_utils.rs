use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};

/// JWT claims used exclusively for the SeaORM Pro `/admin/` panel
/// (its bundled frontend requires a Bearer token in localStorage).
/// Storefront user auth uses stateful server-side sessions + HttpOnly cookies.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdminClaims {
    pub sub: String,
    pub admin_id: i32,
    pub email: String,
    pub exp: usize,
    pub iat: usize,
}

pub fn generate_admin_jwt(admin_id: i32, email: &str, secret: &str) -> Result<String, String> {
    let now = Utc::now();
    // 7 days token validity
    let expiration = (now + Duration::days(7)).timestamp() as usize;

    let claims = AdminClaims {
        sub: admin_id.to_string(),
        admin_id,
        email: email.to_string(),
        exp: expiration,
        iat: now.timestamp() as usize,
    };

    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| e.to_string())
}

pub fn verify_admin_jwt(token: &str, secret: &str) -> Result<AdminClaims, String> {
    decode::<AdminClaims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|e| e.to_string())
}
