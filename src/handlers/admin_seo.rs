use axum::{
    extract::{FromRequest, Multipart, Path, Query, Request, State},
    http::{header, StatusCode},
    Json,
};
use chrono::Utc;
use sea_orm::{ActiveModelTrait, EntityTrait, QueryOrder, Set};
use serde::Deserialize;
use serde_json::Value as JsonValue;
use uuid::Uuid;

use crate::{
    dtos::{
        admin_catalog::PaginationDto,
        admin_seo::{
            AdminSeoItemDto, SeoKpiCardDto, SeoListQuery, SeoListResponseDto,
            SeoMutationResponseDto, SeoSimpleResponseDto,
        },
    },
    entities::{prelude::SeoMetadata, seo_metadata},
    handlers::users::AppState,
    utils::{
        db_errors::{bad_request, map_db_error, not_found, ApiErrorResponse},
        upload_utils::save_catalog_media,
    },
};

fn normalize_path(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed.starts_with('/') {
        trimmed.to_string()
    } else {
        format!("/{trimmed}")
    }
}

fn evaluate_health(m: &seo_metadata::Model) -> (&'static str, Vec<String>) {
    let mut issues = Vec::new();
    let title_ok = m
        .meta_title
        .as_deref()
        .map(str::trim)
        .is_some_and(|s| !s.is_empty());
    let desc_ok = m
        .meta_description
        .as_deref()
        .map(str::trim)
        .is_some_and(|s| !s.is_empty());
    let og_img_ok = m
        .og_image_url
        .as_deref()
        .map(str::trim)
        .is_some_and(|s| !s.is_empty());

    if !title_ok {
        issues.push("Missing meta title".to_string());
    } else if m.meta_title.as_deref().unwrap_or("").chars().count() > 65 {
        issues.push("Meta title exceeds 65 chars".to_string());
    }
    if !desc_ok {
        issues.push("Missing meta description".to_string());
    } else if m.meta_description.as_deref().unwrap_or("").chars().count() > 165 {
        issues.push("Meta description exceeds 165 chars".to_string());
    }
    if !og_img_ok {
        issues.push("No OpenGraph share image".to_string());
    }
    if !title_ok || !desc_ok {
        ("MISSING", issues)
    } else if !issues.is_empty() {
        ("WARNING", issues)
    } else {
        ("GOOD", issues)
    }
}

fn to_dto(m: seo_metadata::Model) -> AdminSeoItemDto {
    let (health, health_issues) = evaluate_health(&m);
    AdminSeoItemDto {
        id: m.id,
        page_path: m.page_path,
        entity_type: m.entity_type,
        entity_id: m.entity_id,
        meta_title: m.meta_title,
        meta_description: m.meta_description,
        canonical_url: m.canonical_url,
        robots: m.robots,
        og_title: m.og_title,
        og_description: m.og_description,
        og_image_url: m.og_image_url,
        og_type: m.og_type,
        twitter_card: m.twitter_card,
        structured_data: m.structured_data,
        health: health.to_string(),
        health_issues,
        created_at: m.created_at.to_rfc3339(),
        updated_at: m.updated_at.to_rfc3339(),
    }
}

/// GET /api/admin/seo
pub async fn list_seo_routes(
    State(state): State<AppState>,
    Query(query): Query<SeoListQuery>,
) -> Result<Json<SeoListResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(10).clamp(1, 100);

    let all = SeoMetadata::find()
        .order_by_asc(seo_metadata::Column::PagePath)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "listing SEO routes", false))?;

    let mut good_count = 0usize;
    let mut missing_or_warn = 0usize;
    let mut schema_count = 0usize;
    let mut indexable = 0usize;

    let dtos: Vec<AdminSeoItemDto> = all
        .into_iter()
        .map(|m| {
            let dto = to_dto(m);
            match dto.health.as_str() {
                "GOOD" => good_count += 1,
                _ => missing_or_warn += 1,
            }
            if dto.structured_data.is_some() {
                schema_count += 1;
            }
            if !dto
                .robots
                .as_deref()
                .unwrap_or("index, follow")
                .to_ascii_lowercase()
                .contains("noindex")
            {
                indexable += 1;
            }
            dto
        })
        .collect();

    let total_all = dtos.len();
    let kpi_cards = vec![
        SeoKpiCardDto {
            key: "total".to_string(),
            title: "Configured Routes".to_string(),
            value: total_all.to_string(),
            subtitle: format!("{indexable} indexable"),
            tone: "primary".to_string(),
        },
        SeoKpiCardDto {
            key: "good".to_string(),
            title: "Healthy Metadata".to_string(),
            value: good_count.to_string(),
            subtitle: "Title, desc & OG image set".to_string(),
            tone: "positive".to_string(),
        },
        SeoKpiCardDto {
            key: "issues".to_string(),
            title: "Needs Attention".to_string(),
            value: missing_or_warn.to_string(),
            subtitle: "Missing fields or too long".to_string(),
            tone: if missing_or_warn > 0 { "warning".to_string() } else { "positive".to_string() },
        },
        SeoKpiCardDto {
            key: "schema".to_string(),
            title: "JSON-LD Enabled".to_string(),
            value: schema_count.to_string(),
            subtitle: "Rich search snippets".to_string(),
            tone: "primary".to_string(),
        },
    ];

    let search_q = query
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_ascii_lowercase);
    let etype_f = query
        .entity_type
        .as_deref()
        .unwrap_or("ALL")
        .to_ascii_lowercase();
    let health_f = query.health.as_deref().unwrap_or("ALL").to_ascii_uppercase();
    let robots_f = query.robots.as_deref().unwrap_or("ALL").to_ascii_uppercase();

    let filtered: Vec<AdminSeoItemDto> = dtos
        .into_iter()
        .filter(|item| {
            if etype_f != "all" && item.entity_type.to_ascii_lowercase() != etype_f {
                return false;
            }
            if health_f != "ALL" && item.health != health_f {
                return false;
            }
            let is_noindex = item
                .robots
                .as_deref()
                .unwrap_or("index, follow")
                .to_ascii_lowercase()
                .contains("noindex");
            match robots_f.as_str() {
                "INDEX" if is_noindex => return false,
                "NOINDEX" if !is_noindex => return false,
                _ => {}
            }
            if let Some(ref q) = search_q {
                let hay = format!(
                    "{} {} {} {}",
                    item.page_path,
                    item.meta_title.as_deref().unwrap_or(""),
                    item.meta_description.as_deref().unwrap_or(""),
                    item.og_title.as_deref().unwrap_or("")
                )
                .to_ascii_lowercase();
                if !hay.contains(q) {
                    return false;
                }
            }
            true
        })
        .collect();

    let total_items = filtered.len() as u64;
    let total_pages = if total_items == 0 {
        1
    } else {
        total_items.div_ceil(limit)
    };
    let clamped_page = page.min(total_pages);
    let offset = (clamped_page.saturating_sub(1)).saturating_mul(limit) as usize;
    let items: Vec<AdminSeoItemDto> = filtered
        .into_iter()
        .skip(offset)
        .take(limit as usize)
        .collect();

    Ok(Json(SeoListResponseDto {
        kpi_cards,
        items,
        pagination: PaginationDto {
            page: clamped_page,
            limit,
            total_items,
            total_pages,
        },
    }))
}

#[derive(Debug, Default, Deserialize)]
struct SeoJsonPayload {
    id: Option<Uuid>,
    page_path: Option<String>,
    entity_type: Option<String>,
    entity_id: Option<Uuid>,
    meta_title: Option<String>,
    meta_description: Option<String>,
    canonical_url: Option<String>,
    robots: Option<String>,
    og_title: Option<String>,
    og_description: Option<String>,
    og_image_url: Option<String>,
    og_type: Option<String>,
    twitter_card: Option<String>,
    structured_data: Option<JsonValue>,
    clear_og_image: Option<bool>,
}

/// POST /api/admin/seo — Unified multipart/JSON create & update upsert
pub async fn upsert_seo_route(
    State(state): State<AppState>,
    req: Request,
) -> Result<(StatusCode, Json<SeoMutationResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let content_type = req
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_ascii_lowercase();

    let mut fields = SeoJsonPayload::default();
    let mut uploaded_og_url: Option<String> = None;

    if content_type.starts_with("multipart/form-data") {
        let mut mp = Multipart::from_request(req, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid multipart form data: {e}"), None))?;

        while let Some(field) = mp
            .next_field()
            .await
            .map_err(|e| bad_request(format!("Error reading multipart field: {e}"), None))?
        {
            let name = field.name().unwrap_or("").to_string();
            if name == "og_image_file" {
                let has_file = field.file_name().is_some_and(|f| !f.trim().is_empty());
                if has_file {
                    let (_, url) = save_catalog_media(field, "seo", false)
                        .await
                        .map_err(|m| bad_request(m, Some("og_image_file")))?;
                    uploaded_og_url = Some(url);
                }
                continue;
            }
            let val = field
                .text()
                .await
                .map_err(|e| bad_request(format!("Failed reading field '{name}': {e}"), Some(&name)))?;
            let trimmed = val.trim().to_string();
            match name.as_str() {
                "id" if !trimmed.is_empty() => {
                    fields.id = Some(
                        Uuid::parse_str(&trimmed)
                            .map_err(|_| bad_request("Invalid SEO record UUID.", Some("id")))?,
                    );
                }
                "page_path" => fields.page_path = Some(trimmed),
                "entity_type" => fields.entity_type = Some(trimmed),
                "entity_id" if !trimmed.is_empty() => {
                    fields.entity_id = Some(
                        Uuid::parse_str(&trimmed)
                            .map_err(|_| bad_request("Invalid entity UUID.", Some("entity_id")))?,
                    );
                }
                "meta_title" => fields.meta_title = Some(trimmed),
                "meta_description" => fields.meta_description = Some(trimmed),
                "canonical_url" => fields.canonical_url = Some(trimmed),
                "robots" => fields.robots = Some(trimmed),
                "og_title" => fields.og_title = Some(trimmed),
                "og_description" => fields.og_description = Some(trimmed),
                "og_image_url" => fields.og_image_url = Some(trimmed),
                "og_type" => fields.og_type = Some(trimmed),
                "twitter_card" => fields.twitter_card = Some(trimmed),
                "clear_og_image" => {
                    fields.clear_og_image = Some(matches!(
                        trimmed.to_ascii_lowercase().as_str(),
                        "true" | "1" | "yes" | "on"
                    ));
                }
                "structured_data" if !trimmed.is_empty() => {
                    let parsed: JsonValue = serde_json::from_str(&trimmed).map_err(|e| {
                        bad_request(
                            format!("Invalid JSON-LD structured data: {e}"),
                            Some("structured_data"),
                        )
                    })?;
                    fields.structured_data = Some(parsed);
                }
                _ => {}
            }
        }
    } else {
        let Json(body) = Json::<SeoJsonPayload>::from_request(req, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid JSON payload: {e}"), None))?;
        fields = body;
    }

    let page_path = normalize_path(fields.page_path.as_deref().unwrap_or(""));
    if page_path.is_empty() {
        return Err(bad_request("Page path is required (e.g. /collections/silk).", Some("page_path")));
    }

    let entity_type = fields
        .entity_type
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("page")
        .to_ascii_lowercase();

    let clean_opt = |v: Option<String>| v.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    let now = Utc::now().into();

    if let Some(id) = fields.id {
        let existing = SeoMetadata::find_by_id(id)
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "loading SEO route", false))?
            .ok_or_else(|| not_found("SEO route not found."))?;

        let og_img = if let Some(u) = uploaded_og_url {
            Some(u)
        } else if fields.clear_og_image.unwrap_or(false) {
            None
        } else if let Some(raw) = fields.og_image_url {
            let t = raw.trim().to_string();
            if t.is_empty() { None } else { Some(t) }
        } else {
            existing.og_image_url.clone()
        };

        let mut active: seo_metadata::ActiveModel = existing.into();
        active.page_path = Set(page_path);
        active.entity_type = Set(entity_type);
        active.entity_id = Set(fields.entity_id);
        active.meta_title = Set(clean_opt(fields.meta_title));
        active.meta_description = Set(clean_opt(fields.meta_description));
        active.canonical_url = Set(clean_opt(fields.canonical_url));
        active.robots = Set(clean_opt(fields.robots).or_else(|| Some("index, follow".to_string())));
        active.og_title = Set(clean_opt(fields.og_title));
        active.og_description = Set(clean_opt(fields.og_description));
        active.og_image_url = Set(og_img);
        active.og_type = Set(clean_opt(fields.og_type).or_else(|| Some("website".to_string())));
        active.twitter_card = Set(clean_opt(fields.twitter_card).or_else(|| Some("summary_large_image".to_string())));
        active.structured_data = Set(fields.structured_data);
        active.updated_at = Set(now);

        let updated = active
            .update(&state.db)
            .await
            .map_err(|e| map_db_error(e, "updating SEO route", false))?;

        Ok((
            StatusCode::OK,
            Json(SeoMutationResponseDto {
                success: true,
                message: "SEO route updated successfully.".to_string(),
                item: to_dto(updated),
            }),
        ))
    } else {
        let og_img = uploaded_og_url.or_else(|| clean_opt(fields.og_image_url));
        let model = seo_metadata::ActiveModel {
            id: Set(Uuid::new_v4()),
            page_path: Set(page_path),
            entity_type: Set(entity_type),
            entity_id: Set(fields.entity_id),
            meta_title: Set(clean_opt(fields.meta_title)),
            meta_description: Set(clean_opt(fields.meta_description)),
            canonical_url: Set(clean_opt(fields.canonical_url)),
            robots: Set(clean_opt(fields.robots).or_else(|| Some("index, follow".to_string()))),
            og_title: Set(clean_opt(fields.og_title)),
            og_description: Set(clean_opt(fields.og_description)),
            og_image_url: Set(og_img),
            og_type: Set(clean_opt(fields.og_type).or_else(|| Some("website".to_string()))),
            twitter_card: Set(clean_opt(fields.twitter_card).or_else(|| Some("summary_large_image".to_string()))),
            structured_data: Set(fields.structured_data),
            created_at: Set(now),
            updated_at: Set(now),
        };

        let inserted = model
            .insert(&state.db)
            .await
            .map_err(|e| map_db_error(e, "creating SEO route", false))?;

        Ok((
            StatusCode::CREATED,
            Json(SeoMutationResponseDto {
                success: true,
                message: "SEO route created successfully.".to_string(),
                item: to_dto(inserted),
            }),
        ))
    }
}

/// DELETE /api/admin/seo/{id}
pub async fn delete_seo_route(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<SeoSimpleResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let res = SeoMetadata::delete_by_id(id)
        .exec(&state.db)
        .await
        .map_err(|e| map_db_error(e, "deleting SEO route", true))?;
    if res.rows_affected == 0 {
        return Err(not_found("SEO route not found."));
    }
    Ok(Json(SeoSimpleResponseDto {
        success: true,
        message: "SEO route deleted permanently.".to_string(),
    }))
}
