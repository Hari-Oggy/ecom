use axum::{
    extract::{FromRequest, Multipart, Path, Query, Request, State},
    http::{header, HeaderMap, StatusCode},
    Json,
};
use chrono::Utc;
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, IntoActiveModel, QueryFilter, Set};
use std::path::Path as StdPath;
use tokio::fs;
use uuid::Uuid;

use crate::{
    dtos::serial::{
        CreateSeoDto, SeoMetadataDto, SeoPathQuery, SeoResponse, UpdateSeoDto, UploadResponse,
    },
    entities::seo_metadata,
    handlers::users::AppState,
};

fn model_to_dto(model: seo_metadata::Model) -> SeoMetadataDto {
    SeoMetadataDto {
        id: model.id,
        page_path: model.page_path,
        entity_type: model.entity_type,
        entity_id: model.entity_id,
        meta_title: model.meta_title,
        meta_description: model.meta_description,
        canonical_url: model.canonical_url,
        robots: model.robots,
        og_title: model.og_title,
        og_description: model.og_description,
        og_image_url: model.og_image_url,
        og_type: model.og_type,
        twitter_card: model.twitter_card,
        structured_data: model.structured_data,
        created_at: model.created_at.to_utc(),
        updated_at: model.updated_at.to_utc(),
    }
}

/// Resolves the public base URL (e.g. "http://127.0.0.1:3000" or "https://yourdomain.com")
/// Prioritizes `BASE_URL` environment variable if configured, else derives from Host/X-Forwarded headers.
pub fn resolve_base_url(headers: &HeaderMap) -> String {
    if let Ok(base) = std::env::var("BASE_URL") {
        let trimmed = base.trim();
        if !trimmed.is_empty() {
            return trimmed.trim_end_matches('/').to_string();
        }
    }

    let host = headers
        .get(header::HOST)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("127.0.0.1:3000");

    let proto = headers
        .get("x-forwarded-proto")
        .and_then(|v: &header::HeaderValue| v.to_str().ok())
        .unwrap_or("http");

    format!("{}://{}", proto, host)
}

/// Validates image signature magic bytes to guarantee the uploaded file is a valid image
fn is_valid_image_bytes(bytes: &[u8], ext: &str) -> bool {
    if bytes.len() < 4 {
        return false;
    }
    match ext {
        "jpg" | "jpeg" => bytes.starts_with(&[0xFF, 0xD8, 0xFF]),
        "png" => bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]),
        "gif" => bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a"),
        "webp" => bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP",
        "svg" => {
            let sample_len = bytes.len().min(512);
            let sample = String::from_utf8_lossy(&bytes[..sample_len]).to_lowercase();
            sample.contains("<svg") || sample.contains("<?xml")
        }
        "avif" => {
            let sample_len = bytes.len().min(64);
            let sample = String::from_utf8_lossy(&bytes[..sample_len]);
            sample.contains("ftyp")
        }
        _ => false,
    }
}

/// Helper that validates and stores an uploaded image file into `media/seo/`
/// and returns the complete public URL (e.g. "http://127.0.0.1:3000/media/seo/<random_name>.jpg")
pub async fn save_uploaded_image_from_field(
    field: axum::extract::multipart::Field<'_>,
    base_url: &str,
) -> Result<String, (StatusCode, String)> {
    let upload_dir = "media/seo";
    if let Err(e) = fs::create_dir_all(upload_dir).await {
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Failed to create media directory: {}", e),
        ));
    }

    let file_name = field.file_name().unwrap_or("image.jpg").to_string();
    let ext = StdPath::new(&file_name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("jpg")
        .to_lowercase();

    let allowed_exts = ["jpg", "jpeg", "png", "webp", "gif", "svg", "avif"];
    if !allowed_exts.contains(&ext.as_str()) {
        return Err((
            StatusCode::BAD_REQUEST,
            format!(
                "Unsupported file format '.{}'. Allowed: jpg, jpeg, png, webp, gif, svg, avif",
                ext
            ),
        ));
    }

    let bytes = field.bytes().await.map_err(|e| {
        (
            StatusCode::BAD_REQUEST,
            format!("Failed to read upload file data: {}", e),
        )
    })?;

    if bytes.is_empty() {
        return Err((StatusCode::BAD_REQUEST, "Uploaded image file is empty".to_string()));
    }

    if !is_valid_image_bytes(&bytes, &ext) {
        return Err((
            StatusCode::BAD_REQUEST,
            format!("Uploaded file content is not a valid {} image", ext),
        ));
    }

    // Generate collision-resistant random filename: timestamp-uuid.ext
    let new_file_name = format!(
        "{}-{}.{}",
        Utc::now().timestamp_millis(),
        Uuid::new_v4().simple(),
        ext
    );
    let file_path = format!("{}/{}", upload_dir, new_file_name);

    fs::write(&file_path, bytes).await.map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Failed to save image file to disk: {}", e),
        )
    })?;

    // Full absolute URL for OpenGraph crawlers
    Ok(format!("{}/media/seo/{}", base_url, new_file_name))
}

/// GET /api/seo?path=/products/summer-tshirt
/// Fetches SEO metadata for any specific page URL path
pub async fn get_seo_by_path(
    Query(query): Query<SeoPathQuery>,
    State(state): State<AppState>,
) -> (StatusCode, Json<SeoResponse>) {
    let normalized_path = if query.path.starts_with('/') {
        query.path.trim().to_string()
    } else {
        format!("/{}", query.path.trim())
    };

    let result = seo_metadata::Entity::find()
        .filter(seo_metadata::Column::PagePath.eq(&normalized_path))
        .one(&state.db)
        .await;

    match result {
        Ok(Some(model)) => (
            StatusCode::OK,
            Json(SeoResponse {
                success: true,
                message: "SEO metadata retrieved successfully".to_string(),
                data: Some(model_to_dto(model)),
            }),
        ),
        Ok(None) => (
            StatusCode::NOT_FOUND,
            Json(SeoResponse {
                success: false,
                message: format!("No SEO metadata found for path '{}'", normalized_path),
                data: None,
            }),
        ),
        Err(err) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(SeoResponse {
                success: false,
                message: format!("Database error retrieving SEO metadata: {}", err),
                data: None,
            }),
        ),
    }
}

/// GET /api/seo/:id
/// Fetches SEO metadata by its primary key UUID
pub async fn get_seo_by_id(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
) -> (StatusCode, Json<SeoResponse>) {
    let result = seo_metadata::Entity::find_by_id(id).one(&state.db).await;

    match result {
        Ok(Some(model)) => (
            StatusCode::OK,
            Json(SeoResponse {
                success: true,
                message: "SEO metadata retrieved successfully".to_string(),
                data: Some(model_to_dto(model)),
            }),
        ),
        Ok(None) => (
            StatusCode::NOT_FOUND,
            Json(SeoResponse {
                success: false,
                message: format!("No SEO metadata found with id '{}'", id),
                data: None,
            }),
        ),
        Err(err) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(SeoResponse {
                success: false,
                message: format!("Database error retrieving SEO metadata: {}", err),
                data: None,
            }),
        ),
    }
}

/// GET /api/seo/entity/:type/:id
/// Fetches SEO metadata by entity type and ID (e.g. product or category)
pub async fn get_seo_by_entity(
    Path((entity_type, entity_id)): Path<(String, Uuid)>,
    State(state): State<AppState>,
) -> (StatusCode, Json<SeoResponse>) {
    let result = seo_metadata::Entity::find()
        .filter(seo_metadata::Column::EntityType.eq(&entity_type))
        .filter(seo_metadata::Column::EntityId.eq(entity_id))
        .one(&state.db)
        .await;

    match result {
        Ok(Some(model)) => (
            StatusCode::OK,
            Json(SeoResponse {
                success: true,
                message: "SEO metadata retrieved successfully for entity".to_string(),
                data: Some(model_to_dto(model)),
            }),
        ),
        Ok(None) => (
            StatusCode::NOT_FOUND,
            Json(SeoResponse {
                success: false,
                message: format!(
                    "No SEO metadata found for entity type '{}' with id '{}'",
                    entity_type, entity_id
                ),
                data: None,
            }),
        ),
        Err(err) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(SeoResponse {
                success: false,
                message: format!("Database error retrieving entity SEO: {}", err),
                data: None,
            }),
        ),
    }
}

/// POST /api/seo
/// Unified endpoint supporting BOTH:
/// 1. Multipart form submissions (`<form enctype="multipart/form-data">` with text fields + `og_image` file)
/// 2. JSON requests (`application/json`)
pub async fn create_seo(
    State(state): State<AppState>,
    request: Request,
) -> (StatusCode, Json<SeoResponse>) {
    let base_url = resolve_base_url(request.headers());
    let content_type = request
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    let mut payload = if content_type.contains("multipart/form-data") {
        let mut multipart = match Multipart::from_request(request, &state).await {
            Ok(m) => m,
            Err(e) => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(SeoResponse {
                        success: false,
                        message: format!("Invalid multipart form data: {}", e),
                        data: None,
                    }),
                );
            }
        };

        let mut page_path = String::new();
        let mut entity_type = None;
        let mut entity_id = None;
        let mut meta_title = None;
        let mut meta_description = None;
        let mut canonical_url = None;
        let mut robots = None;
        let mut og_title = None;
        let mut og_description = None;
        let mut og_image_url = None;
        let mut og_type = None;
        let mut twitter_card = None;
        let mut structured_data = None;

        while let Ok(Some(field)) = multipart.next_field().await {
            let field_name = field.name().unwrap_or("").to_string();

            // Detect image file field (e.g. "og_image", "image", "og_image_file" or any field having a filename)
            let has_filename = field.file_name().map(|f| !f.trim().is_empty()).unwrap_or(false);
            if field_name == "og_image" || field_name == "image" || field_name == "og_image_file" || has_filename {
                if has_filename {
                    match save_uploaded_image_from_field(field, &base_url).await {
                        Ok(url) => og_image_url = Some(url),
                        Err((status, err_msg)) => {
                            return (
                                status,
                                Json(SeoResponse {
                                    success: false,
                                    message: err_msg,
                                    data: None,
                                }),
                            );
                        }
                    }
                    continue;
                }
            }

            // Text form field
            let text_val = field.text().await.unwrap_or_default().trim().to_string();
            if text_val.is_empty() {
                continue;
            }

            match field_name.as_str() {
                "page_path" | "path" => page_path = text_val,
                "meta_title" | "title" => meta_title = Some(text_val),
                "og_title" | "name" => og_title = Some(text_val),
                "meta_description" | "description" => meta_description = Some(text_val),
                "og_description" => og_description = Some(text_val),
                "og_image_url" => {
                    if og_image_url.is_none() {
                        og_image_url = Some(text_val);
                    }
                }
                "canonical_url" => canonical_url = Some(text_val),
                "robots" => robots = Some(text_val),
                "entity_type" => entity_type = Some(text_val),
                "entity_id" => entity_id = Uuid::parse_str(&text_val).ok(),
                "og_type" => og_type = Some(text_val),
                "twitter_card" => twitter_card = Some(text_val),
                "structured_data" => structured_data = serde_json::from_str(&text_val).ok(),
                _ => {}
            }
        }

        CreateSeoDto {
            page_path,
            entity_type,
            entity_id,
            meta_title,
            meta_description,
            canonical_url,
            robots,
            og_title,
            og_description,
            og_image_url,
            og_type,
            twitter_card,
            structured_data,
        }
    } else {
        // Fallback: Parse application/json
        let Json(json_dto) = match Json::<CreateSeoDto>::from_request(request, &state).await {
            Ok(j) => j,
            Err(e) => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(SeoResponse {
                        success: false,
                        message: format!("Invalid JSON body: {}", e),
                        data: None,
                    }),
                );
            }
        };
        json_dto
    };

    // Ensure og_image_url has the full absolute URL if passed as a relative path
    if let Some(ref mut img_url) = payload.og_image_url {
        if img_url.starts_with('/') {
            *img_url = format!("{}{}", base_url, img_url);
        }
    }

    // Validate payload constraints (e.g. max character limits like og_title <= 30)
    use validator::Validate;
    if let Err(validation_errors) = payload.validate() {
        return (
            StatusCode::BAD_REQUEST,
            Json(SeoResponse {
                success: false,
                message: format!("Validation error: {}", validation_errors),
                data: None,
            }),
        );
    }

    if payload.page_path.trim().is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(SeoResponse {
                success: false,
                message: "Field 'page_path' (or 'path') is required".to_string(),
                data: None,
            }),
        );
    }

    let normalized_path = if payload.page_path.starts_with('/') {
        payload.page_path.trim().to_string()
    } else {
        format!("/{}", payload.page_path.trim())
    };

    // Fallback: if meta_title is missing, use og_title or fallback name
    let final_meta_title = payload
        .meta_title
        .or_else(|| payload.og_title.clone());

    let final_og_title = payload
        .og_title
        .or_else(|| final_meta_title.clone());

    let final_og_description = payload
        .og_description
        .or_else(|| payload.meta_description.clone());

    // Check if page_path already exists (since page_path is UNIQUE) - Upsert if it exists
    let existing = seo_metadata::Entity::find()
        .filter(seo_metadata::Column::PagePath.eq(&normalized_path))
        .one(&state.db)
        .await;

    match existing {
        Ok(Some(existing_model)) => {
            let mut active: seo_metadata::ActiveModel = existing_model.into();
            if final_meta_title.is_some() {
                active.meta_title = Set(final_meta_title);
            }
            if payload.meta_description.is_some() {
                active.meta_description = Set(payload.meta_description);
            }
            if payload.canonical_url.is_some() {
                active.canonical_url = Set(payload.canonical_url);
            }
            if payload.robots.is_some() {
                active.robots = Set(payload.robots);
            }
            if final_og_title.is_some() {
                active.og_title = Set(final_og_title);
            }
            if final_og_description.is_some() {
                active.og_description = Set(final_og_description);
            }
            if payload.og_image_url.is_some() {
                active.og_image_url = Set(payload.og_image_url);
            }
            if payload.og_type.is_some() {
                active.og_type = Set(payload.og_type);
            }
            if payload.twitter_card.is_some() {
                active.twitter_card = Set(payload.twitter_card);
            }
            if payload.structured_data.is_some() {
                active.structured_data = Set(payload.structured_data);
            }
            active.updated_at = Set(Utc::now().into());

            return match active.update(&state.db).await {
                Ok(updated) => (
                    StatusCode::OK,
                    Json(SeoResponse {
                        success: true,
                        message: "SEO metadata updated successfully".to_string(),
                        data: Some(model_to_dto(updated)),
                    }),
                ),
                Err(err) => (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(SeoResponse {
                        success: false,
                        message: format!("Failed to update existing SEO metadata: {}", err),
                        data: None,
                    }),
                ),
            };
        }
        Err(err) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(SeoResponse {
                    success: false,
                    message: format!("Database error checking path uniqueness: {}", err),
                    data: None,
                }),
            );
        }
        Ok(None) => {}
    }

    let now = Utc::now().into();
    let new_model = seo_metadata::ActiveModel {
        id: Set(Uuid::new_v4()),
        page_path: Set(normalized_path),
        entity_type: Set(payload.entity_type.unwrap_or_else(|| "page".to_string())),
        entity_id: Set(payload.entity_id),
        meta_title: Set(final_meta_title),
        meta_description: Set(payload.meta_description),
        canonical_url: Set(payload.canonical_url),
        robots: Set(payload.robots.or_else(|| Some("index, follow".to_string()))),
        og_title: Set(final_og_title),
        og_description: Set(final_og_description),
        og_image_url: Set(payload.og_image_url),
        og_type: Set(payload.og_type.or_else(|| Some("website".to_string()))),
        twitter_card: Set(payload
            .twitter_card
            .or_else(|| Some("summary_large_image".to_string()))),
        structured_data: Set(payload.structured_data),
        created_at: Set(now),
        updated_at: Set(now),
    };

    match new_model.insert(&state.db).await {
        Ok(model) => (
            StatusCode::CREATED,
            Json(SeoResponse {
                success: true,
                message: "SEO metadata created successfully".to_string(),
                data: Some(model_to_dto(model)),
            }),
        ),
        Err(err) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(SeoResponse {
                success: false,
                message: format!("Failed to create SEO metadata: {}", err),
                data: None,
            }),
        ),
    }
}

/// PUT /api/seo/:id
/// Updates an existing SEO metadata record supporting both multipart form and JSON
pub async fn update_seo(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
    request: Request,
) -> (StatusCode, Json<SeoResponse>) {
    let base_url = resolve_base_url(request.headers());
    let content_type = request
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    let existing = match seo_metadata::Entity::find_by_id(id).one(&state.db).await {
        Ok(Some(model)) => model,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(SeoResponse {
                    success: false,
                    message: format!("No SEO metadata found with id '{}'", id),
                    data: None,
                }),
            );
        }
        Err(err) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(SeoResponse {
                    success: false,
                    message: format!("Database error: {}", err),
                    data: None,
                }),
            );
        }
    };

    let mut payload = if content_type.contains("multipart/form-data") {
        let mut multipart = match Multipart::from_request(request, &state).await {
            Ok(m) => m,
            Err(e) => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(SeoResponse {
                        success: false,
                        message: format!("Invalid multipart form data: {}", e),
                        data: None,
                    }),
                );
            }
        };

        let mut page_path = None;
        let mut entity_type = None;
        let mut entity_id = None;
        let mut meta_title = None;
        let mut meta_description = None;
        let mut canonical_url = None;
        let mut robots = None;
        let mut og_title = None;
        let mut og_description = None;
        let mut og_image_url = None;
        let mut og_type = None;
        let mut twitter_card = None;
        let mut structured_data = None;

        while let Ok(Some(field)) = multipart.next_field().await {
            let field_name = field.name().unwrap_or("").to_string();

            let has_filename = field.file_name().map(|f| !f.trim().is_empty()).unwrap_or(false);
            if field_name == "og_image" || field_name == "image" || field_name == "og_image_file" || has_filename {
                if has_filename {
                    match save_uploaded_image_from_field(field, &base_url).await {
                        Ok(url) => og_image_url = Some(url),
                        Err((status, err_msg)) => {
                            return (
                                status,
                                Json(SeoResponse {
                                    success: false,
                                    message: err_msg,
                                    data: None,
                                }),
                            );
                        }
                    }
                    continue;
                }
            }

            let text_val = field.text().await.unwrap_or_default().trim().to_string();
            if text_val.is_empty() {
                continue;
            }

            match field_name.as_str() {
                "page_path" | "path" => page_path = Some(text_val),
                "meta_title" | "title" => meta_title = Some(text_val),
                "og_title" | "name" => og_title = Some(text_val),
                "meta_description" | "description" => meta_description = Some(text_val),
                "og_description" => og_description = Some(text_val),
                "og_image_url" => og_image_url = Some(text_val),
                "canonical_url" => canonical_url = Some(text_val),
                "robots" => robots = Some(text_val),
                "entity_type" => entity_type = Some(text_val),
                "entity_id" => entity_id = Uuid::parse_str(&text_val).ok(),
                "og_type" => og_type = Some(text_val),
                "twitter_card" => twitter_card = Some(text_val),
                "structured_data" => structured_data = serde_json::from_str(&text_val).ok(),
                _ => {}
            }
        }

        UpdateSeoDto {
            page_path,
            entity_type,
            entity_id,
            meta_title,
            meta_description,
            canonical_url,
            robots,
            og_title,
            og_description,
            og_image_url,
            og_type,
            twitter_card,
            structured_data,
        }
    } else {
        let Json(json_dto) = match Json::<UpdateSeoDto>::from_request(request, &state).await {
            Ok(j) => j,
            Err(e) => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(SeoResponse {
                        success: false,
                        message: format!("Invalid JSON body: {}", e),
                        data: None,
                    }),
                );
            }
        };
        json_dto
    };

    // Validate payload constraints (e.g. max character limits like og_title <= 30)
    use validator::Validate;
    if let Err(validation_errors) = payload.validate() {
        return (
            StatusCode::BAD_REQUEST,
            Json(SeoResponse {
                success: false,
                message: format!("Validation error: {}", validation_errors),
                data: None,
            }),
        );
    }

    if let Some(ref mut img_url) = payload.og_image_url {
        if img_url.starts_with('/') {
            *img_url = format!("{}{}", base_url, img_url);
        }
    }

    let mut active = existing.into_active_model();

    if let Some(path) = payload.page_path {
        let normalized = if path.starts_with('/') {
            path.trim().to_string()
        } else {
            format!("/{}", path.trim())
        };
        active.page_path = Set(normalized);
    }
    if let Some(entity_type) = payload.entity_type {
        active.entity_type = Set(entity_type);
    }
    if payload.entity_id.is_some() {
        active.entity_id = Set(payload.entity_id);
    }
    if payload.meta_title.is_some() {
        active.meta_title = Set(payload.meta_title);
    } else if payload.og_title.is_some() {
        active.meta_title = Set(payload.og_title.clone());
    }
    if payload.meta_description.is_some() {
        active.meta_description = Set(payload.meta_description);
    }
    if payload.canonical_url.is_some() {
        active.canonical_url = Set(payload.canonical_url);
    }
    if payload.robots.is_some() {
        active.robots = Set(payload.robots);
    }
    if payload.og_title.is_some() {
        active.og_title = Set(payload.og_title);
    }
    if payload.og_description.is_some() {
        active.og_description = Set(payload.og_description);
    }
    if payload.og_image_url.is_some() {
        active.og_image_url = Set(payload.og_image_url);
    }
    if payload.og_type.is_some() {
        active.og_type = Set(payload.og_type);
    }
    if payload.twitter_card.is_some() {
        active.twitter_card = Set(payload.twitter_card);
    }
    if payload.structured_data.is_some() {
        active.structured_data = Set(payload.structured_data);
    }
    active.updated_at = Set(Utc::now().into());

    match active.update(&state.db).await {
        Ok(model) => (
            StatusCode::OK,
            Json(SeoResponse {
                success: true,
                message: "SEO metadata updated successfully".to_string(),
                data: Some(model_to_dto(model)),
            }),
        ),
        Err(err) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(SeoResponse {
                success: false,
                message: format!("Failed to update SEO metadata: {}", err),
                data: None,
            }),
        ),
    }
}

/// DELETE /api/seo/:id
/// Deletes an SEO metadata record (SuperAdmin Only)
pub async fn delete_seo(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
) -> (StatusCode, Json<SeoResponse>) {
    let existing = match seo_metadata::Entity::find_by_id(id).one(&state.db).await {
        Ok(Some(model)) => model,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(SeoResponse {
                    success: false,
                    message: format!("No SEO metadata found with id '{}'", id),
                    data: None,
                }),
            );
        }
        Err(err) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(SeoResponse {
                    success: false,
                    message: format!("Database error: {}", err),
                    data: None,
                }),
            );
        }
    };

    match seo_metadata::Entity::delete_by_id(id)
        .exec(&state.db)
        .await
    {
        Ok(_) => (
            StatusCode::OK,
            Json(SeoResponse {
                success: true,
                message: "SEO metadata deleted successfully".to_string(),
                data: Some(model_to_dto(existing)),
            }),
        ),
        Err(err) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(SeoResponse {
                success: false,
                message: format!("Failed to delete SEO metadata: {}", err),
                data: None,
            }),
        ),
    }
}

/// POST /api/seo/upload-image
/// Standalone upload endpoint returning absolute URL (e.g. "http://127.0.0.1:3000/media/seo/<file>")
pub async fn upload_seo_image(
    headers: HeaderMap,
    mut multipart: Multipart,
) -> (StatusCode, Json<UploadResponse>) {
    let base_url = resolve_base_url(&headers);

    while let Ok(Some(field)) = multipart.next_field().await {
        match save_uploaded_image_from_field(field, &base_url).await {
            Ok(public_url) => {
                return (
                    StatusCode::CREATED,
                    Json(UploadResponse {
                        success: true,
                        message: "Image uploaded successfully".to_string(),
                        url: Some(public_url),
                    }),
                );
            }
            Err((status, err_msg)) => {
                return (
                    status,
                    Json(UploadResponse {
                        success: false,
                        message: err_msg,
                        url: None,
                    }),
                );
            }
        }
    }

    (
        StatusCode::BAD_REQUEST,
        Json(UploadResponse {
            success: false,
            message: "No image file provided in multipart request".to_string(),
            url: None,
        }),
    )
}
