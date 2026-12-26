use axum::{http::StatusCode, Json};
use sea_orm::{DbErr, RuntimeErr, SqlErr};
use serde::Serialize;
use tracing::error;

#[derive(Debug, Serialize)]
pub struct ApiErrorResponse {
    pub success: bool,
    pub code: &'static str,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub field: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub can_archive: Option<bool>,
}

fn friendly_field_from_constraint(raw: &str) -> Option<(String, &'static str)> {
    let lower = raw.to_ascii_lowercase();
    if lower.contains("slug") {
        Some(("slug".to_string(), "A record with this URL slug already exists. Choose a unique slug."))
    } else if lower.contains("sku_prefix") {
        Some(("sku_prefix".to_string(), "This SKU prefix is already used by another fabric type."))
    } else if lower.contains("sku") {
        Some(("sku".to_string(), "This SKU code already exists. Choose a unique SKU."))
    } else if lower.contains("fabric_types_name") || (lower.contains("fabric_types") && lower.contains("name")) {
        Some(("name".to_string(), "A fabric type with this name already exists."))
    } else if lower.contains("idempotency_key") {
        Some(("idempotency_key".to_string(), "This submission was already processed (duplicate idempotency key)."))
    } else if lower.contains("order_number") {
        Some(("order_number".to_string(), "An order with this order number already exists."))
    } else if lower.contains("gateway_payment_id") || lower.contains("gateway_order_id") {
        Some(("gateway_payment_id".to_string(), "A payment record with this gateway reference already exists."))
    } else if lower.contains("email") {
        Some(("email".to_string(), "An account with this email address already exists."))
    } else if lower.contains("username") {
        Some(("username".to_string(), "An account with this username already exists."))
    } else {
        None
    }
}

/// Converts any SeaORM / PostgreSQL error (including unique, FK, not-null, check, and cast errors)
/// into a clean, understandable HTTP status + structured JSON response without leaking raw SQL.
pub fn map_db_error(err: DbErr, context: &str, is_delete: bool) -> (StatusCode, Json<ApiErrorResponse>) {
    // Try SeaORM's structured SqlErr classification first
    if let Some(sql_err) = err.sql_err() {
        let raw_msg = err.to_string();
        match sql_err {
            SqlErr::UniqueConstraintViolation(detail) => {
                let combined = format!("{detail} {raw_msg}");
                let (field, msg) = friendly_field_from_constraint(&combined)
                    .unwrap_or_else(|| ("unknown".to_string(), "A duplicate value conflicts with an existing record."));
                return (
                    StatusCode::CONFLICT,
                    Json(ApiErrorResponse {
                        success: false,
                        code: "UNIQUE_VIOLATION",
                        message: msg.to_string(),
                        field: if field == "unknown" { None } else { Some(field) },
                        can_archive: None,
                    }),
                );
            }
            SqlErr::ForeignKeyConstraintViolation(detail) => {
                let lower = format!("{detail} {raw_msg}").to_ascii_lowercase();
                if is_delete {
                    let is_order_ref = lower.contains("order_items") || lower.contains("orders");
                    let msg = if is_order_ref {
                        "Cannot delete this product because it is referenced by existing customer orders. Archive it instead to hide it from the storefront."
                    } else {
                        "Cannot delete this record because other records still reference it."
                    };
                    return (
                        StatusCode::CONFLICT,
                        Json(ApiErrorResponse {
                            success: false,
                            code: "FOREIGN_KEY_RESTRICT",
                            message: msg.to_string(),
                            field: None,
                            can_archive: Some(is_order_ref),
                        }),
                    );
                }

                let field = if lower.contains("category_id") {
                    Some("category_id".to_string())
                } else if lower.contains("product_id") {
                    Some("product_id".to_string())
                } else {
                    None
                };
                return (
                    StatusCode::BAD_REQUEST,
                    Json(ApiErrorResponse {
                        success: false,
                        code: "FOREIGN_KEY_INVALID",
                        message: "The referenced parent record does not exist or was deleted.".to_string(),
                        field,
                        can_archive: None,
                    }),
                );
            }
            _ => {}
        }
    }

    // Fallback inspection of SQLSTATE code directly from SQLx error text
    let raw = match &err {
        DbErr::Exec(RuntimeErr::SqlxError(e)) | DbErr::Query(RuntimeErr::SqlxError(e)) => e.to_string(),
        other => other.to_string(),
    };
    let lower = raw.to_ascii_lowercase();

    if lower.contains("23505") || lower.contains("duplicate key") {
        let (field, msg) = friendly_field_from_constraint(&lower)
            .unwrap_or_else(|| ("unknown".to_string(), "A duplicate value conflicts with an existing record."));
        return (
            StatusCode::CONFLICT,
            Json(ApiErrorResponse {
                success: false,
                code: "UNIQUE_VIOLATION",
                message: msg.to_string(),
                field: if field == "unknown" { None } else { Some(field) },
                can_archive: None,
            }),
        );
    }

    if lower.contains("23503") || lower.contains("foreign key constraint") {
        let is_order_ref = lower.contains("order_items") || lower.contains("orders");
        let msg = if is_delete && is_order_ref {
            "Cannot delete this product because it is referenced by existing customer orders. Archive it instead."
        } else if is_delete {
            "Cannot delete this record because other records depend on it."
        } else {
            "The referenced parent record does not exist."
        };
        return (
            if is_delete { StatusCode::CONFLICT } else { StatusCode::BAD_REQUEST },
            Json(ApiErrorResponse {
                success: false,
                code: if is_delete { "FOREIGN_KEY_RESTRICT" } else { "FOREIGN_KEY_INVALID" },
                message: msg.to_string(),
                field: None,
                can_archive: if is_delete && is_order_ref { Some(true) } else { None },
            }),
        );
    }

    if lower.contains("23502") || lower.contains("not-null constraint") {
        return (
            StatusCode::BAD_REQUEST,
            Json(ApiErrorResponse {
                success: false,
                code: "MISSING_REQUIRED_FIELD",
                message: "A required field is missing or null. Please fill out all mandatory inputs.".to_string(),
                field: None,
                can_archive: None,
            }),
        );
    }

    if lower.contains("23514") || lower.contains("check constraint") {
        return (
            StatusCode::BAD_REQUEST,
            Json(ApiErrorResponse {
                success: false,
                code: "CHECK_VIOLATION",
                message: "One or more values violate database validation rules.".to_string(),
                field: None,
                can_archive: None,
            }),
        );
    }

    if lower.contains("22p02") || lower.contains("invalid input syntax") {
        return (
            StatusCode::BAD_REQUEST,
            Json(ApiErrorResponse {
                success: false,
                code: "INVALID_FORMAT",
                message: "Invalid identifier or numeric format supplied.".to_string(),
                field: None,
                can_archive: None,
            }),
        );
    }

    if lower.contains("22001") || lower.contains("value too long") {
        return (
            StatusCode::BAD_REQUEST,
            Json(ApiErrorResponse {
                success: false,
                code: "VALUE_TOO_LONG",
                message: "One of the text fields exceeds the maximum allowed character length.".to_string(),
                field: None,
                can_archive: None,
            }),
        );
    }

    error!("unmapped database error ({context}): {raw}");
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(ApiErrorResponse {
            success: false,
            code: "DATABASE_ERROR",
            message: format!("A database error occurred while processing {context}."),
            field: None,
            can_archive: None,
        }),
    )
}

/// Convenience helper for returning a structured validation error response.
pub fn bad_request(message: impl Into<String>, field: Option<&str>) -> (StatusCode, Json<ApiErrorResponse>) {
    (
        StatusCode::BAD_REQUEST,
        Json(ApiErrorResponse {
            success: false,
            code: "VALIDATION_ERROR",
            message: message.into(),
            field: field.map(ToOwned::to_owned),
            can_archive: None,
        }),
    )
}

pub fn not_found(message: impl Into<String>) -> (StatusCode, Json<ApiErrorResponse>) {
    (
        StatusCode::NOT_FOUND,
        Json(ApiErrorResponse {
            success: false,
            code: "NOT_FOUND",
            message: message.into(),
            field: None,
            can_archive: None,
        }),
    )
}

pub fn conflict(
    message: impl Into<String>,
    field: Option<&str>,
    can_archive: Option<bool>,
) -> (StatusCode, Json<ApiErrorResponse>) {
    (
        StatusCode::CONFLICT,
        Json(ApiErrorResponse {
            success: false,
            code: "CONFLICT",
            message: message.into(),
            field: field.map(ToOwned::to_owned),
            can_archive,
        }),
    )
}
