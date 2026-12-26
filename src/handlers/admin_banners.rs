use axum::{
    extract::{FromRequest, Multipart, Path, Query, Request, State},
    http::{header, StatusCode},
    Json,
};
use chrono::{DateTime, FixedOffset, NaiveDateTime, TimeZone, Utc};
use sea_orm::{
    ActiveModelTrait, EntityTrait, QueryOrder, Set, TransactionTrait,
};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    dtos::{
        admin_banners::{
            BannerItemDto, BannerKpiCardDto, BannerMutationResponseDto, BannerReorderDto,
            BannerSimpleResponseDto, BannerToggleDto, BannersListQuery, BannersListResponseDto,
        },
        admin_catalog::PaginationDto,
    },
    entities::{banners, prelude::Banners},
    handlers::users::AppState,
    utils::{
        db_errors::{bad_request, map_db_error, not_found, ApiErrorResponse},
        upload_utils::save_catalog_media,
    },
};

fn compute_live_status(b: &banners::Model, now: DateTime<Utc>) -> &'static str {
    if !b.is_active {
        return "INACTIVE";
    }
    if b.display_type.eq_ignore_ascii_case("scheduled") {
        if let Some(start) = b.start_date {
            if now < start.with_timezone(&Utc) {
                return "SCHEDULED";
            }
        }
        if let Some(end) = b.end_date {
            if now > end.with_timezone(&Utc) {
                return "EXPIRED";
            }
        }
    }
    "LIVE"
}

fn banner_to_dto(b: banners::Model, now: DateTime<Utc>) -> BannerItemDto {
    let live_status = compute_live_status(&b, now).to_string();
    BannerItemDto {
        id: b.id,
        title: b.title,
        subtitle: b.subtitle,
        image_video: b.image_video,
        media_type: b.media_type,
        thumbnail_url: b.thumbnail_url,
        mobile_image_video: b.mobile_image_video,
        mobile_media_type: b.mobile_media_type,
        mobile_thumbnail_url: b.mobile_thumbnail_url,
        redirect_url: b.redirect_url,
        cta_label: b.cta_label,
        display_type: b.display_type,
        start_date: b.start_date.map(|d| d.to_rfc3339()),
        end_date: b.end_date.map(|d| d.to_rfc3339()),
        display_order: b.display_order,
        is_active: b.is_active,
        live_status,
        created_at: b.created_at.to_rfc3339(),
        updated_at: b.updated_at.to_rfc3339(),
    }
}

fn parse_optional_datetime(
    raw: Option<String>,
    field: &str,
) -> Result<Option<DateTime<FixedOffset>>, (StatusCode, Json<ApiErrorResponse>)> {
    let Some(val) = raw.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    if let Ok(dt) = DateTime::parse_from_rfc3339(&val) {
        return Ok(Some(dt));
    }
    // Support HTML datetime-local inputs (e.g. 2026-12-26T18:30 or 2026-12-26T18:30:00)
    for fmt in ["%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M"] {
        if let Ok(naive) = NaiveDateTime::parse_from_str(&val, fmt) {
            let utc_dt = Utc.from_utc_datetime(&naive);
            return Ok(Some(utc_dt.fixed_offset()));
        }
    }
    Err(bad_request(
        format!("Invalid date/time format for {field}. Use ISO-8601 or datetime-local."),
        Some(field),
    ))
}

fn normalize_media_type(raw: Option<&str>, url: &str) -> String {
    if let Some(m) = raw.map(|s| s.trim().to_ascii_lowercase()) {
        if m == "video" || m == "image" {
            return m;
        }
    }
    let lower = url.to_ascii_lowercase();
    if lower.ends_with(".mp4") || lower.ends_with(".webm") || lower.ends_with(".mov") {
        "video".to_string()
    } else {
        "image".to_string()
    }
}

fn is_safe_url_or_path(s: &str) -> bool {
    let t = s.trim();
    t.is_empty()
        || t.starts_with('/')
        || t.starts_with("http://")
        || t.starts_with("https://")
}

/// GET /api/admin/banners
pub async fn list_banners(
    State(state): State<AppState>,
    Query(query): Query<BannersListQuery>,
) -> Result<Json<BannersListResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(10).clamp(1, 100);
    let now = Utc::now();

    let all_banners = Banners::find()
        .order_by_asc(banners::Column::DisplayOrder)
        .order_by_desc(banners::Column::CreatedAt)
        .all(&state.db)
        .await
        .map_err(|e| map_db_error(e, "listing banners", false))?;

    let mut live_count = 0usize;
    let mut scheduled_upcoming = 0usize;
    let mut expired_or_inactive = 0usize;
    let mut video_count = 0usize;

    for b in &all_banners {
        match compute_live_status(b, now) {
            "LIVE" => live_count += 1,
            "SCHEDULED" => scheduled_upcoming += 1,
            _ => expired_or_inactive += 1,
        }
        if b.media_type == "video" || b.mobile_media_type.as_deref() == Some("video") {
            video_count += 1;
        }
    }

    let kpi_cards = vec![
        BannerKpiCardDto {
            key: "live".to_string(),
            title: "Live on Storefront".to_string(),
            value: live_count.to_string(),
            subtitle: format!("{} total banners", all_banners.len()),
            tone: "positive".to_string(),
        },
        BannerKpiCardDto {
            key: "scheduled".to_string(),
            title: "Scheduled Upcoming".to_string(),
            value: scheduled_upcoming.to_string(),
            subtitle: "Time-based campaigns".to_string(),
            tone: "primary".to_string(),
        },
        BannerKpiCardDto {
            key: "video".to_string(),
            title: "Video Campaigns".to_string(),
            value: video_count.to_string(),
            subtitle: "Desktop / mobile reels".to_string(),
            tone: "primary".to_string(),
        },
        BannerKpiCardDto {
            key: "inactive".to_string(),
            title: "Inactive / Expired".to_string(),
            value: expired_or_inactive.to_string(),
            subtitle: "Paused or past end date".to_string(),
            tone: if expired_or_inactive > 0 { "warning".to_string() } else { "positive".to_string() },
        },
    ];

    let search_q = query
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_ascii_lowercase);
    let dtype_f = query
        .display_type
        .as_deref()
        .unwrap_or("ALL")
        .to_ascii_lowercase();
    let status_f = query.status.as_deref().unwrap_or("ALL").to_ascii_uppercase();
    let media_f = query
        .media_type
        .as_deref()
        .unwrap_or("ALL")
        .to_ascii_lowercase();

    let filtered: Vec<BannerItemDto> = all_banners
        .into_iter()
        .filter(|b| {
            if dtype_f != "all" && b.display_type.to_ascii_lowercase() != dtype_f {
                return false;
            }
            let live = compute_live_status(b, now);
            if status_f != "ALL" && live != status_f {
                return false;
            }
            if media_f != "all" {
                let d_match = b.media_type.eq_ignore_ascii_case(&media_f);
                let m_match = b
                    .mobile_media_type
                    .as_deref()
                    .is_some_and(|m| m.eq_ignore_ascii_case(&media_f));
                if !d_match && !m_match {
                    return false;
                }
            }
            if let Some(ref q) = search_q {
                let hay = format!(
                    "{} {} {} {}",
                    b.title.as_deref().unwrap_or(""),
                    b.subtitle.as_deref().unwrap_or(""),
                    b.redirect_url.as_deref().unwrap_or(""),
                    b.cta_label.as_deref().unwrap_or("")
                )
                .to_ascii_lowercase();
                if !hay.contains(q) {
                    return false;
                }
            }
            true
        })
        .map(|b| banner_to_dto(b, now))
        .collect();

    let total_items = filtered.len() as u64;
    let total_pages = if total_items == 0 {
        1
    } else {
        total_items.div_ceil(limit)
    };
    let clamped_page = page.min(total_pages);
    let offset = (clamped_page.saturating_sub(1)).saturating_mul(limit) as usize;
    let items: Vec<BannerItemDto> = filtered
        .into_iter()
        .skip(offset)
        .take(limit as usize)
        .collect();

    Ok(Json(BannersListResponseDto {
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
struct BannerJsonPayload {
    id: Option<Uuid>,
    title: Option<String>,
    subtitle: Option<String>,
    image_video: Option<String>,
    media_type: Option<String>,
    thumbnail_url: Option<String>,
    mobile_image_video: Option<String>,
    mobile_media_type: Option<String>,
    mobile_thumbnail_url: Option<String>,
    redirect_url: Option<String>,
    cta_label: Option<String>,
    display_type: Option<String>,
    start_date: Option<String>,
    end_date: Option<String>,
    display_order: Option<i32>,
    is_active: Option<bool>,
    clear_mobile: Option<bool>,
    clear_desktop_thumbnail: Option<bool>,
    clear_mobile_thumbnail: Option<bool>,
}

/// POST /api/admin/banners — Unified multipart/JSON create & update upsert
/// Supports permanent & scheduled campaigns with separate desktop & mobile image/video + video poster thumbnails.
pub async fn upsert_banner(
    State(state): State<AppState>,
    req: Request,
) -> Result<(StatusCode, Json<BannerMutationResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let content_type = req
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_ascii_lowercase();

    let mut fields = BannerJsonPayload::default();
    let mut uploaded_desktop: Option<(&'static str, String)> = None;
    let mut uploaded_desktop_thumb: Option<String> = None;
    let mut uploaded_mobile: Option<(&'static str, String)> = None;
    let mut uploaded_mobile_thumb: Option<String> = None;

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
            match name.as_str() {
                "desktop_media_file" => {
                    let has_file = field.file_name().is_some_and(|f| !f.trim().is_empty());
                    if has_file {
                        let (kind, url) = save_catalog_media(field, "banners/desktop", true)
                            .await
                            .map_err(|m| bad_request(m, Some("desktop_media_file")))?;
                        uploaded_desktop = Some((kind, url));
                    }
                }
                "desktop_thumbnail_file" => {
                    let has_file = field.file_name().is_some_and(|f| !f.trim().is_empty());
                    if has_file {
                        let (_, url) = save_catalog_media(field, "banners/thumbnails", false)
                            .await
                            .map_err(|m| bad_request(m, Some("desktop_thumbnail_file")))?;
                        uploaded_desktop_thumb = Some(url);
                    }
                }
                "mobile_media_file" => {
                    let has_file = field.file_name().is_some_and(|f| !f.trim().is_empty());
                    if has_file {
                        let (kind, url) = save_catalog_media(field, "banners/mobile", true)
                            .await
                            .map_err(|m| bad_request(m, Some("mobile_media_file")))?;
                        uploaded_mobile = Some((kind, url));
                    }
                }
                "mobile_thumbnail_file" => {
                    let has_file = field.file_name().is_some_and(|f| !f.trim().is_empty());
                    if has_file {
                        let (_, url) = save_catalog_media(field, "banners/thumbnails", false)
                            .await
                            .map_err(|m| bad_request(m, Some("mobile_thumbnail_file")))?;
                        uploaded_mobile_thumb = Some(url);
                    }
                }
                _ => {
                    let val = field
                        .text()
                        .await
                        .map_err(|e| bad_request(format!("Failed reading field '{name}': {e}"), Some(&name)))?;
                    let trimmed = val.trim().to_string();
                    match name.as_str() {
                        "id" if !trimmed.is_empty() => {
                            fields.id = Some(Uuid::parse_str(&trimmed).map_err(|_| {
                                bad_request("Invalid banner UUID.", Some("id"))
                            })?);
                        }
                        "title" => fields.title = Some(trimmed),
                        "subtitle" => fields.subtitle = Some(trimmed),
                        "image_video" => fields.image_video = Some(trimmed),
                        "media_type" => fields.media_type = Some(trimmed),
                        "thumbnail_url" => fields.thumbnail_url = Some(trimmed),
                        "mobile_image_video" => fields.mobile_image_video = Some(trimmed),
                        "mobile_media_type" => fields.mobile_media_type = Some(trimmed),
                        "mobile_thumbnail_url" => fields.mobile_thumbnail_url = Some(trimmed),
                        "redirect_url" => fields.redirect_url = Some(trimmed),
                        "cta_label" => fields.cta_label = Some(trimmed),
                        "display_type" => fields.display_type = Some(trimmed),
                        "start_date" => fields.start_date = Some(trimmed),
                        "end_date" => fields.end_date = Some(trimmed),
                        "display_order" if !trimmed.is_empty() => {
                            fields.display_order = Some(trimmed.parse::<i32>().map_err(|_| {
                                bad_request("Display order must be an integer.", Some("display_order"))
                            })?);
                        }
                        "is_active" => {
                            fields.is_active = Some(matches!(
                                trimmed.to_ascii_lowercase().as_str(),
                                "true" | "1" | "yes" | "on"
                            ));
                        }
                        "clear_mobile" => {
                            fields.clear_mobile = Some(matches!(
                                trimmed.to_ascii_lowercase().as_str(),
                                "true" | "1" | "yes" | "on"
                            ));
                        }
                        "clear_desktop_thumbnail" => {
                            fields.clear_desktop_thumbnail = Some(matches!(
                                trimmed.to_ascii_lowercase().as_str(),
                                "true" | "1" | "yes" | "on"
                            ));
                        }
                        "clear_mobile_thumbnail" => {
                            fields.clear_mobile_thumbnail = Some(matches!(
                                trimmed.to_ascii_lowercase().as_str(),
                                "true" | "1" | "yes" | "on"
                            ));
                        }
                        _ => {}
                    }
                }
            }
        }
    } else {
        let Json(json_body) = Json::<BannerJsonPayload>::from_request(req, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid JSON payload: {e}"), None))?;
        fields = json_body;
    }

    let display_type = fields
        .display_type
        .as_deref()
        .unwrap_or("permanent")
        .trim()
        .to_ascii_lowercase();
    if !matches!(display_type.as_str(), "permanent" | "scheduled") {
        return Err(bad_request(
            "Display type must be 'permanent' or 'scheduled'.",
            Some("display_type"),
        ));
    }

    let mut start_date = parse_optional_datetime(fields.start_date, "start_date")?;
    let mut end_date = parse_optional_datetime(fields.end_date, "end_date")?;

    if display_type == "scheduled" {
        if start_date.is_none() {
            return Err(bad_request(
                "Scheduled banners require a start date and time.",
                Some("start_date"),
            ));
        }
        if let (Some(s), Some(e)) = (start_date, end_date) {
            if e <= s {
                return Err(bad_request(
                    "End date/time must be strictly after the start date/time.",
                    Some("end_date"),
                ));
            }
        }
    } else {
        // Permanent banners ignore schedule window
        start_date = None;
        end_date = None;
    }

    let redirect_url = fields
        .redirect_url
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    if let Some(ref u) = redirect_url {
        if !is_safe_url_or_path(u) {
            return Err(bad_request(
                "Target URL must start with '/', 'http://', or 'https://'.",
                Some("redirect_url"),
            ));
        }
    }

    let title = fields
        .title
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let subtitle = fields
        .subtitle
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let cta_label = fields
        .cta_label
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let now_utc = Utc::now();
    let now = now_utc.into();

    if let Some(id) = fields.id {
        let existing = Banners::find_by_id(id)
            .one(&state.db)
            .await
            .map_err(|e| map_db_error(e, "loading banner for update", false))?
            .ok_or_else(|| not_found("Banner not found."))?;

        let (desktop_url, desktop_type) = if let Some((kind, url)) = uploaded_desktop {
            (url, kind.to_string())
        } else if let Some(url) = fields.image_video.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
            let mt = normalize_media_type(fields.media_type.as_deref(), &url);
            (url, mt)
        } else {
            let mt = fields
                .media_type
                .as_deref()
                .map(|s| normalize_media_type(Some(s), &existing.image_video))
                .unwrap_or_else(|| existing.media_type.clone());
            (existing.image_video.clone(), mt)
        };

        let desktop_thumb = if let Some(url) = uploaded_desktop_thumb {
            Some(url)
        } else if fields.clear_desktop_thumbnail.unwrap_or(false) {
            None
        } else if let Some(raw) = fields.thumbnail_url {
            let t = raw.trim().to_string();
            if t.is_empty() { None } else { Some(t) }
        } else {
            existing.thumbnail_url.clone()
        };

        let (mobile_url, mobile_type) = if fields.clear_mobile.unwrap_or(false) {
            (None, None)
        } else if let Some((kind, url)) = uploaded_mobile {
            (Some(url), Some(kind.to_string()))
        } else if let Some(url) = fields.mobile_image_video.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
            let mt = normalize_media_type(fields.mobile_media_type.as_deref(), &url);
            (Some(url), Some(mt))
        } else {
            (existing.mobile_image_video.clone(), existing.mobile_media_type.clone())
        };

        let mobile_thumb = if fields.clear_mobile.unwrap_or(false) || fields.clear_mobile_thumbnail.unwrap_or(false) {
            None
        } else if let Some(url) = uploaded_mobile_thumb {
            Some(url)
        } else if let Some(raw) = fields.mobile_thumbnail_url {
            let t = raw.trim().to_string();
            if t.is_empty() { None } else { Some(t) }
        } else {
            existing.mobile_thumbnail_url.clone()
        };

        let mut active: banners::ActiveModel = existing.into();
        active.title = Set(title);
        active.subtitle = Set(subtitle);
        active.image_video = Set(desktop_url);
        active.media_type = Set(desktop_type);
        active.thumbnail_url = Set(desktop_thumb);
        active.mobile_image_video = Set(mobile_url);
        active.mobile_media_type = Set(mobile_type);
        active.mobile_thumbnail_url = Set(mobile_thumb);
        active.redirect_url = Set(redirect_url);
        active.cta_label = Set(cta_label);
        active.display_type = Set(display_type);
        active.start_date = Set(start_date);
        active.end_date = Set(end_date);
        if let Some(order) = fields.display_order {
            active.display_order = Set(order.max(0));
        }
        if let Some(is_active) = fields.is_active {
            active.is_active = Set(is_active);
        }
        active.updated_at = Set(now);

        let updated = active
            .update(&state.db)
            .await
            .map_err(|e| map_db_error(e, "updating banner", false))?;

        Ok((
            StatusCode::OK,
            Json(BannerMutationResponseDto {
                success: true,
                message: "Banner updated successfully.".to_string(),
                banner: banner_to_dto(updated, now_utc),
            }),
        ))
    } else {
        let (desktop_url, desktop_type) = if let Some((kind, url)) = uploaded_desktop {
            (url, kind.to_string())
        } else if let Some(url) = fields.image_video.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
            let mt = normalize_media_type(fields.media_type.as_deref(), &url);
            (url, mt)
        } else {
            return Err(bad_request(
                "Desktop banner image or video is required.",
                Some("desktop_media_file"),
            ));
        };

        let desktop_thumb = uploaded_desktop_thumb.or_else(|| {
            fields
                .thumbnail_url
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
        });

        let (mobile_url, mobile_type) = if let Some((kind, url)) = uploaded_mobile {
            (Some(url), Some(kind.to_string()))
        } else if let Some(url) = fields.mobile_image_video.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
            let mt = normalize_media_type(fields.mobile_media_type.as_deref(), &url);
            (Some(url), Some(mt))
        } else {
            (None, None)
        };

        let mobile_thumb = uploaded_mobile_thumb.or_else(|| {
            fields
                .mobile_thumbnail_url
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
        });

        let display_order = match fields.display_order {
            Some(o) => o.max(0),
            None => {
                let last = Banners::find()
                    .order_by_desc(banners::Column::DisplayOrder)
                    .one(&state.db)
                    .await
                    .map_err(|e| map_db_error(e, "determining banner order", false))?;
                last.map(|b| b.display_order.saturating_add(1)).unwrap_or(1)
            }
        };

        let new_banner = banners::ActiveModel {
            id: Set(Uuid::new_v4()),
            title: Set(title),
            subtitle: Set(subtitle),
            image_video: Set(desktop_url),
            media_type: Set(desktop_type),
            thumbnail_url: Set(desktop_thumb),
            mobile_image_video: Set(mobile_url),
            mobile_media_type: Set(mobile_type),
            mobile_thumbnail_url: Set(mobile_thumb),
            redirect_url: Set(redirect_url),
            cta_label: Set(cta_label),
            display_type: Set(display_type),
            start_date: Set(start_date),
            end_date: Set(end_date),
            display_order: Set(display_order),
            is_active: Set(fields.is_active.unwrap_or(true)),
            created_at: Set(now),
            updated_at: Set(now),
        };

        let inserted = new_banner
            .insert(&state.db)
            .await
            .map_err(|e| map_db_error(e, "creating banner", false))?;

        Ok((
            StatusCode::CREATED,
            Json(BannerMutationResponseDto {
                success: true,
                message: "Banner created successfully.".to_string(),
                banner: banner_to_dto(inserted, now_utc),
            }),
        ))
    }
}

/// POST /api/admin/banners/{id}/toggle
pub async fn toggle_banner_active(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(payload): Json<BannerToggleDto>,
) -> Result<Json<BannerMutationResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let existing = Banners::find_by_id(id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading banner", false))?
        .ok_or_else(|| not_found("Banner not found."))?;

    let now_utc = Utc::now();
    let mut active: banners::ActiveModel = existing.into();
    active.is_active = Set(payload.is_active);
    active.updated_at = Set(now_utc.into());

    let updated = active
        .update(&state.db)
        .await
        .map_err(|e| map_db_error(e, "toggling banner status", false))?;

    Ok(Json(BannerMutationResponseDto {
        success: true,
        message: if payload.is_active {
            "Banner activated.".to_string()
        } else {
            "Banner paused.".to_string()
        },
        banner: banner_to_dto(updated, now_utc),
    }))
}

/// POST /api/admin/banners/reorder — Atomic display order swap
pub async fn reorder_banners(
    State(state): State<AppState>,
    Json(payload): Json<BannerReorderDto>,
) -> Result<Json<BannerSimpleResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    if payload.ordered_ids.is_empty() {
        return Err(bad_request("ordered_ids cannot be empty.", Some("ordered_ids")));
    }

    let txn = state
        .db
        .begin()
        .await
        .map_err(|e| map_db_error(e, "starting banner reorder", false))?;

    let now = Utc::now().into();
    for (idx, id) in payload.ordered_ids.iter().enumerate() {
        if let Some(existing) = Banners::find_by_id(*id)
            .one(&txn)
            .await
            .map_err(|e| map_db_error(e, "loading banner for reorder", false))?
        {
            let mut active: banners::ActiveModel = existing.into();
            active.display_order = Set((idx + 1) as i32);
            active.updated_at = Set(now);
            active
                .update(&txn)
                .await
                .map_err(|e| map_db_error(e, "updating banner order", false))?;
        }
    }

    txn.commit()
        .await
        .map_err(|e| map_db_error(e, "committing banner reorder", false))?;

    Ok(Json(BannerSimpleResponseDto {
        success: true,
        message: "Banner display order saved.".to_string(),
    }))
}

/// POST /api/admin/banners/{id}/duplicate
pub async fn duplicate_banner(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<(StatusCode, Json<BannerMutationResponseDto>), (StatusCode, Json<ApiErrorResponse>)> {
    let existing = Banners::find_by_id(id)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "loading banner to duplicate", false))?
        .ok_or_else(|| not_found("Banner not found."))?;

    let last = Banners::find()
        .order_by_desc(banners::Column::DisplayOrder)
        .one(&state.db)
        .await
        .map_err(|e| map_db_error(e, "determining duplicate banner order", false))?;
    let next_order = last.map(|b| b.display_order.saturating_add(1)).unwrap_or(1);

    let now_utc = Utc::now();
    let now = now_utc.into();
    let copy_title = existing
        .title
        .as_deref()
        .map(|t| format!("{t} (Copy)"))
        .unwrap_or_else(|| "Untitled Banner (Copy)".to_string());

    let new_banner = banners::ActiveModel {
        id: Set(Uuid::new_v4()),
        title: Set(Some(copy_title)),
        subtitle: Set(existing.subtitle),
        image_video: Set(existing.image_video),
        media_type: Set(existing.media_type),
        thumbnail_url: Set(existing.thumbnail_url),
        mobile_image_video: Set(existing.mobile_image_video),
        mobile_media_type: Set(existing.mobile_media_type),
        mobile_thumbnail_url: Set(existing.mobile_thumbnail_url),
        redirect_url: Set(existing.redirect_url),
        cta_label: Set(existing.cta_label),
        display_type: Set(existing.display_type),
        start_date: Set(existing.start_date),
        end_date: Set(existing.end_date),
        display_order: Set(next_order),
        is_active: Set(false), // Draft copy starts paused so admin can review first
        created_at: Set(now),
        updated_at: Set(now),
    };

    let inserted = new_banner
        .insert(&state.db)
        .await
        .map_err(|e| map_db_error(e, "duplicating banner", false))?;

    Ok((
        StatusCode::CREATED,
        Json(BannerMutationResponseDto {
            success: true,
            message: "Banner duplicated as an inactive draft.".to_string(),
            banner: banner_to_dto(inserted, now_utc),
        }),
    ))
}

/// DELETE /api/admin/banners/{id}
pub async fn delete_banner(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<BannerSimpleResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let res = Banners::delete_by_id(id)
        .exec(&state.db)
        .await
        .map_err(|e| map_db_error(e, "deleting banner", true))?;
    if res.rows_affected == 0 {
        return Err(not_found("Banner not found."));
    }
    Ok(Json(BannerSimpleResponseDto {
        success: true,
        message: "Banner deleted permanently.".to_string(),
    }))
}
