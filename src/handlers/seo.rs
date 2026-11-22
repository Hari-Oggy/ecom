use axum::{
    extract::{Multipart, Path, Query, State},
    http::StatusCode,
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
/// Creates a new SEO metadata record (SuperAdmin Only)
pub async fn create_seo(
    State(state): State<AppState>,
    Json(payload): Json<CreateSeoDto>,
) -> (StatusCode, Json<SeoResponse>) {
    let normalized_path = if payload.page_path.starts_with('/') {
        payload.page_path.trim().to_string()
    } else {
        format!("/{}", payload.page_path.trim())
    };

    // Check if page_path already exists (since page_path is UNIQUE)
    let existing = seo_metadata::Entity::find()
        .filter(seo_metadata::Column::PagePath.eq(&normalized_path))
        .one(&state.db)
        .await;

    match existing {
        Ok(Some(_)) => {
            return (
                StatusCode::CONFLICT,
                Json(SeoResponse {
                    success: false,
                    message: format!("SEO metadata already exists for path '{}'", normalized_path),
                    data: None,
                }),
            );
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
        meta_title: Set(payload.meta_title),
        meta_description: Set(payload.meta_description),
        canonical_url: Set(payload.canonical_url),
        robots: Set(payload.robots.or_else(|| Some("index, follow".to_string()))),
        og_title: Set(payload.og_title),
        og_description: Set(payload.og_description),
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
/// Updates an existing SEO metadata record (SuperAdmin Only)
pub async fn update_seo(
    Path(id): Path<Uuid>,
    State(state): State<AppState>,
    Json(payload): Json<UpdateSeoDto>,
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
/// Accepts multipart/form-data with an image file, saves it to `media/seo/`,
/// and returns the static URL (`/media/seo/<filename>`). (SuperAdmin Only)
pub async fn upload_seo_image(mut multipart: Multipart) -> (StatusCode, Json<UploadResponse>) {
    let upload_dir = "media/seo";
    if let Err(e) = fs::create_dir_all(upload_dir).await {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(UploadResponse {
                success: false,
                message: format!("Failed to create media directory: {}", e),
                url: None,
            }),
        );
    }

    while let Ok(Some(field)) = multipart.next_field().await {
        let file_name = field.file_name().unwrap_or("image.jpg").to_string();
        let ext = StdPath::new(&file_name)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("jpg")
            .to_lowercase();

        let allowed_exts = ["jpg", "jpeg", "png", "webp", "gif", "svg", "avif"];
        if !allowed_exts.contains(&ext.as_str()) {
            return (
                StatusCode::BAD_REQUEST,
                Json(UploadResponse {
                    success: false,
                    message: format!(
                        "Unsupported file format '.{}'. Allowed: jpg, jpeg, png, webp, gif, svg, avif",
                        ext
                    ),
                    url: None,
                }),
            );
        }

        let new_file_name = format!(
            "{}-{}.{}",
            Utc::now().timestamp_millis(),
            Uuid::new_v4().simple(),
            ext
        );
        let file_path = format!("{}/{}", upload_dir, new_file_name);

        match field.bytes().await {
            Ok(data) => {
                if let Err(e) = fs::write(&file_path, data).await {
                    return (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        Json(UploadResponse {
                            success: false,
                            message: format!("Failed to save image file: {}", e),
                            url: None,
                        }),
                    );
                }

                let public_url = format!("/media/seo/{}", new_file_name);
                return (
                    StatusCode::CREATED,
                    Json(UploadResponse {
                        success: true,
                        message: "Image uploaded successfully".to_string(),
                        url: Some(public_url),
                    }),
                );
            }
            Err(e) => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(UploadResponse {
                        success: false,
                        message: format!("Failed to read upload data: {}", e),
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