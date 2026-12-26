use argon2::password_hash::rand_core::{OsRng, RngCore};
use hmac::{Hmac, Mac};
use sha2::Sha256;
use subtle::ConstantTimeEq;
use uuid::Uuid;

type HmacSha256 = Hmac<Sha256>;

pub const ADMIN_RESET_PURPOSE: &str = "ADMIN_PASSWORD_RESET";
pub const USER_RESET_PURPOSE: &str = "USER_PASSWORD_RESET";

/// Generates a uniform 6-digit numeric OTP using OS CSPRNG with rejection sampling
/// to eliminate modulo bias.
pub fn generate_otp_code() -> String {
    const LIMIT: u32 = (u32::MAX / 1_000_000) * 1_000_000;
    loop {
        let candidate = OsRng.next_u32();
        if candidate < LIMIT {
            return format!("{:06}", candidate % 1_000_000);
        }
    }
}

/// Generates a cryptographically strong 256-bit random token (64 lowercase hex chars).
pub fn generate_random_secret_hex() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    hex::encode(bytes)
}

/// Computes HMAC-SHA256 hex digest binding the OTP code to the row ID, purpose, and normalized email.
/// Prevents rainbow tables, plaintext DB leakage, and cross-row/cross-purpose replay attacks.
pub fn compute_otp_hmac(secret: &str, otp_id: Uuid, purpose: &str, email_lower: &str, otp: &str) -> Result<String, String> {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| format!("failed to initialize hmac key: {e}"))?;
    mac.update(otp_id.to_string().as_bytes());
    mac.update(b":");
    mac.update(purpose.as_bytes());
    mac.update(b":");
    mac.update(email_lower.as_bytes());
    mac.update(b":");
    mac.update(otp.as_bytes());
    Ok(hex::encode(mac.finalize().into_bytes()))
}

/// Computes HMAC-SHA256 hex digest for a single-use password reset token bound to its row ID.
pub fn compute_reset_token_hmac(secret: &str, otp_id: Uuid, raw_token_secret: &str) -> Result<String, String> {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| format!("failed to initialize hmac key: {e}"))?;
    mac.update(b"reset:");
    mac.update(otp_id.to_string().as_bytes());
    mac.update(b":");
    mac.update(raw_token_secret.as_bytes());
    Ok(hex::encode(mac.finalize().into_bytes()))
}

/// Constant-time comparison of two strings (e.g. hex HMAC digests or CSRF tokens).
pub fn constant_time_eq_str(a: &str, b: &str) -> bool {
    a.as_bytes().ct_eq(b.as_bytes()).into()
}

/// Formats a password reset token as `{otp_row_id}.{random_secret}` for O(1) lookup + HMAC check.
pub fn pack_reset_token(otp_id: Uuid, raw_secret: &str) -> String {
    format!("{otp_id}.{raw_secret}")
}

/// Parses `{otp_row_id}.{random_secret}` into its UUID and secret component.
pub fn parse_reset_token(token: &str) -> Option<(Uuid, &str)> {
    let (id_str, secret) = token.trim().split_once('.')?;
    if secret.len() != 64 || !secret.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let id = Uuid::parse_str(id_str).ok()?;
    Some((id, secret))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn otp_code_is_six_ascii_digits() {
        for _ in 0..50 {
            let code = generate_otp_code();
            assert_eq!(code.len(), 6);
            assert!(code.bytes().all(|b| b.is_ascii_digit()));
        }
    }

    #[test]
    fn otp_hmac_binds_row_purpose_email_and_code() {
        let id = Uuid::new_v4();
        let h1 = compute_otp_hmac("secret-a", id, ADMIN_RESET_PURPOSE, "admin@example.com", "123456").unwrap();
        let h2 = compute_otp_hmac("secret-a", id, ADMIN_RESET_PURPOSE, "admin@example.com", "123456").unwrap();
        let h_other_code = compute_otp_hmac("secret-a", id, ADMIN_RESET_PURPOSE, "admin@example.com", "654321").unwrap();
        let h_other_email = compute_otp_hmac("secret-a", id, ADMIN_RESET_PURPOSE, "other@example.com", "123456").unwrap();
        let h_other_id = compute_otp_hmac("secret-a", Uuid::new_v4(), ADMIN_RESET_PURPOSE, "admin@example.com", "123456").unwrap();
        let h_other_key = compute_otp_hmac("secret-b", id, ADMIN_RESET_PURPOSE, "admin@example.com", "123456").unwrap();

        assert!(constant_time_eq_str(&h1, &h2));
        assert!(!constant_time_eq_str(&h1, &h_other_code));
        assert!(!constant_time_eq_str(&h1, &h_other_email));
        assert!(!constant_time_eq_str(&h1, &h_other_id));
        assert!(!constant_time_eq_str(&h1, &h_other_key));
    }

    #[test]
    fn reset_token_round_trips_and_rejects_malformed() {
        let id = Uuid::new_v4();
        let secret = generate_random_secret_hex();
        let packed = pack_reset_token(id, &secret);
        let (parsed_id, parsed_secret) = parse_reset_token(&packed).unwrap();
        assert_eq!(parsed_id, id);
        assert_eq!(parsed_secret, secret);
        assert!(parse_reset_token("invalid").is_none());
        assert!(parse_reset_token(&format!("{id}.short")).is_none());

        let h1 = compute_reset_token_hmac("k", id, &secret).unwrap();
        let h2 = compute_reset_token_hmac("k", id, &generate_random_secret_hex()).unwrap();
        assert!(!constant_time_eq_str(&h1, &h2));
    }
}
