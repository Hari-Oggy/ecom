use lettre::{
    message::{header::ContentType, Mailbox, MultiPart, SinglePart},
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};
use std::env;

#[derive(Debug, Clone)]
pub struct SmtpConfig {
    pub host: String,
    pub port: u16,
    pub use_tls: bool,
    pub username: String,
    pub password: String,
    pub from_email: String,
    pub from_name: String,
}

impl SmtpConfig {
    /// Loads SMTP configuration from the repository's `.env` keys (`EMAIL_*`),
    /// falling back to `SMTP_*` aliases if present.
    pub fn from_env() -> Option<Self> {
        let host = env::var("EMAIL_HOST")
            .or_else(|_| env::var("SMTP_HOST"))
            .unwrap_or_else(|_| "smtp.gmail.com".to_string());

        let port = env::var("EMAIL_PORT")
            .or_else(|_| env::var("SMTP_PORT"))
            .ok()
            .and_then(|v| v.parse::<u16>().ok())
            .unwrap_or(587);

        let use_tls = env::var("EMAIL_USE_TLS")
            .map(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "true" | "1" | "yes"))
            .unwrap_or(true);

        let username = env::var("EMAIL_HOST_USER")
            .or_else(|_| env::var("SMTP_USERNAME"))
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())?;

        let password = env::var("EMAIL_HOST_PASSWORD")
            .or_else(|_| env::var("SMTP_PASSWORD"))
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())?;

        let from_email = env::var("DEFAULT_FROM_EMAIL")
            .or_else(|_| env::var("SMTP_FROM_EMAIL"))
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())
            .unwrap_or_else(|| username.clone());

        let from_name = env::var("SMTP_FROM_NAME")
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())
            .unwrap_or_else(|| "Lunara Fashion Admin".to_string());

        Some(Self {
            host,
            port,
            use_tls,
            username,
            password,
            from_email,
            from_name,
        })
    }
}

fn escape_html(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

/// Sends a branded 6-digit password reset OTP email via Google SMTP (or any configured SMTP server).
pub async fn send_admin_otp_email(
    config: &SmtpConfig,
    to_email: &str,
    admin_username: &str,
    otp_code: &str,
    expiry_minutes: i64,
) -> Result<(), String> {
    let safe_username = escape_html(admin_username);
    let from_mailbox: Mailbox = format!("{} <{}>", config.from_name, config.from_email)
        .parse()
        .or_else(|_| config.from_email.parse())
        .map_err(|e| format!("invalid sender email address: {e}"))?;

    let to_mailbox: Mailbox = to_email
        .parse()
        .map_err(|e| format!("invalid recipient email address: {e}"))?;

    let text_body = format!(
        "Hello {admin_username},\n\n\
         Your one-time verification code to reset your Lunara Fashion Admin password is:\n\n\
             {otp_code}\n\n\
         This code expires in {expiry_minutes} minutes and can be used once (maximum 3 verification attempts).\n\
         If you did not request a password reset, you can safely ignore this email.\n\n\
         — Lunara Fashion Atelier Security"
    );

    let html_body = format!(
        r#"<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background-color:#FFF8F8;font-family:Mulish,Arial,sans-serif;color:#201A1C;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #D7C1C5;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="background:#3F081E;padding:24px 28px;color:#FFFFFF;">
        <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#FFD9E1;">Lunara Atelier &bull; Security</div>
        <h1 style="margin:8px 0 0;font-family:Georgia,serif;font-size:22px;font-weight:600;">Password Reset Code</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <p style="margin:0 0 12px;font-size:14px;line-height:1.5;">Hello <strong>{safe_username}</strong>,</p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#524346;">
          Use the 6-digit verification code below to reset your Lunara Fashion Admin Console password.
        </p>
        <div style="background:#FDF0F4;border:1px dashed #8F4955;border-radius:12px;padding:18px;text-align:center;margin-bottom:20px;">
          <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#3F081E;">{otp_code}</span>
        </div>
        <p style="margin:0 0 8px;font-size:12px;color:#524346;">
          This code expires in <strong>{expiry_minutes} minutes</strong> and allows up to <strong>3 attempts</strong>.
        </p>
        <p style="margin:0;font-size:12px;color:#524346;">
          If you did not request this reset, ignore this message—your password has not changed.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>"#
    );

    let email = Message::builder()
        .from(from_mailbox)
        .to(to_mailbox)
        .subject("Lunara Admin — Password Reset Verification Code")
        .multipart(
            MultiPart::alternative()
                .singlepart(
                    SinglePart::builder()
                        .header(ContentType::TEXT_PLAIN)
                        .body(text_body),
                )
                .singlepart(
                    SinglePart::builder()
                        .header(ContentType::TEXT_HTML)
                        .body(html_body),
                ),
        )
        .map_err(|e| format!("failed to build otp email: {e}"))?;

    let creds = Credentials::new(config.username.clone(), config.password.clone());

    let mailer: AsyncSmtpTransport<Tokio1Executor> = if config.port == 465 {
        AsyncSmtpTransport::<Tokio1Executor>::relay(&config.host)
            .map_err(|e| format!("failed to configure implicit tls smtp relay: {e}"))?
            .port(config.port)
            .credentials(creds)
            .build()
    } else if config.use_tls {
        AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&config.host)
            .map_err(|e| format!("failed to configure starttls smtp relay: {e}"))?
            .port(config.port)
            .credentials(creds)
            .build()
    } else {
        AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(&config.host)
            .port(config.port)
            .credentials(creds)
            .build()
    };

    mailer
        .send(email)
        .await
        .map_err(|e| format!("smtp delivery failed: {e}"))?;

    Ok(())
}

/// Sends a branded 6-digit password reset OTP email to a Lunara Fashion storefront customer.
pub async fn send_customer_otp_email(
    config: &SmtpConfig,
    to_email: &str,
    customer_name: &str,
    otp_code: &str,
    expiry_minutes: i64,
) -> Result<(), String> {
    let safe_name = escape_html(customer_name);
    let from_mailbox: Mailbox = format!("{} <{}>", "Lunara Fashion", config.from_email)
        .parse()
        .or_else(|_| config.from_email.parse())
        .map_err(|e| format!("invalid sender email address: {e}"))?;

    let to_mailbox: Mailbox = to_email
        .parse()
        .map_err(|e| format!("invalid recipient email address: {e}"))?;

    let text_body = format!(
        "Hello {customer_name},\n\n\
         Your one-time verification code to reset your Lunara Fashion account password is:\n\n\
             {otp_code}\n\n\
         This code expires in {expiry_minutes} minutes and allows up to 3 verification attempts.\n\
         If you did not request a password reset, you can safely ignore this email.\n\n\
         — Lunara Fashion Boutique"
    );

    let html_body = format!(
        r#"<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background-color:#FFF9FA;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#2A1F24;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E6D2D7;border-radius:18px;overflow:hidden;">
    <tr>
      <td style="background:#4E132B;padding:24px 28px;color:#FFFFFF;">
        <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#FFEEDA;">Lunara Fashion &bull; Boutique Account</div>
        <h1 style="margin:8px 0 0;font-family:Georgia,serif;font-size:22px;font-weight:600;">Password Reset Code</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <p style="margin:0 0 12px;font-size:14px;line-height:1.5;">Hello <strong>{safe_name}</strong>,</p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#6B5A5E;">
          Use the 6-digit verification code below to reset your Lunara Fashion storefront password.
        </p>
        <div style="background:#FDF1F4;border:1px dashed #C69F63;border-radius:14px;padding:18px;text-align:center;margin-bottom:20px;">
          <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#4E132B;">{otp_code}</span>
        </div>
        <p style="margin:0 0 8px;font-size:12px;color:#6B5A5E;">
          This code expires in <strong>{expiry_minutes} minutes</strong> and allows up to <strong>3 attempts</strong>.
        </p>
        <p style="margin:0;font-size:12px;color:#6B5A5E;">
          If you did not request this reset, simply ignore this email — your account remains secure.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>"#
    );

    let email = Message::builder()
        .from(from_mailbox)
        .to(to_mailbox)
        .subject("Lunara Fashion — Your Password Reset Code")
        .multipart(
            MultiPart::alternative()
                .singlepart(
                    SinglePart::builder()
                        .header(ContentType::TEXT_PLAIN)
                        .body(text_body),
                )
                .singlepart(
                    SinglePart::builder()
                        .header(ContentType::TEXT_HTML)
                        .body(html_body),
                ),
        )
        .map_err(|e| format!("failed to build customer otp email: {e}"))?;

    let creds = Credentials::new(config.username.clone(), config.password.clone());

    let mailer: AsyncSmtpTransport<Tokio1Executor> = if config.port == 465 {
        AsyncSmtpTransport::<Tokio1Executor>::relay(&config.host)
            .map_err(|e| format!("failed to configure implicit tls smtp relay: {e}"))?
            .port(config.port)
            .credentials(creds)
            .build()
    } else if config.use_tls {
        AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&config.host)
            .map_err(|e| format!("failed to configure starttls smtp relay: {e}"))?
            .port(config.port)
            .credentials(creds)
            .build()
    } else {
        AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(&config.host)
            .port(config.port)
            .credentials(creds)
            .build()
    };

    mailer
        .send(email)
        .await
        .map_err(|e| format!("smtp delivery failed: {e}"))?;

    Ok(())
}
