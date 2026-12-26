use axum::{
    extract::{Extension, FromRequest, Multipart, Path, Request, State},
    http::{header, StatusCode},
    Json,
};
use chrono::Utc;
use sea_orm::{ActiveModelTrait, EntityTrait, QueryOrder, Set};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    dtos::admin_settings::{
        LoginMediaItem, MaintenanceToggleDto, PublicLoginMediaResponseDto, ReorderLoginMediaDto,
        SiteSettingsDto, SiteSettingsResponseDto, SocialLinkItem,
    },
    entities::{
        prelude::{SiteSettings, SuperAdmins},
        site_settings, super_admins,
    },
    handlers::users::AppState,
    utils::{
        db_errors::{bad_request, map_db_error, not_found, ApiErrorResponse},
        upload_utils::save_catalog_media,
    },
};

fn parse_social_links(val: Option<&serde_json::Value>) -> Vec<SocialLinkItem> {
    val.and_then(|v| serde_json::from_value::<Vec<SocialLinkItem>>(v.clone()).ok())
        .unwrap_or_default()
}

fn parse_login_media(val: Option<&serde_json::Value>) -> Vec<LoginMediaItem> {
    let mut list = val
        .and_then(|v| serde_json::from_value::<Vec<LoginMediaItem>>(v.clone()).ok())
        .unwrap_or_default();
    list.sort_by_key(|m| m.display_order);
    list
}

async fn ensure_settings_row(
    db: &sea_orm::DatabaseConnection,
) -> Result<site_settings::Model, (StatusCode, Json<ApiErrorResponse>)> {
    if let Some(existing) = SiteSettings::find()
        .order_by_asc(site_settings::Column::Id)
        .one(db)
        .await
        .map_err(|e| map_db_error(e, "loading site settings", false))?
    {
        return Ok(existing);
    }

    let now = Utc::now().into();
    let default_row = site_settings::ActiveModel {
        site_name: Set("Lunara Fashion".to_string()),
        store_tagline: Set(Some("Handwoven silks, bridal weaves & boutique fabrics".to_string())),
        logo_url: Set(Some("/console/uploads/lunara-fashion_-elegant-feminine-logo-ca07cf.png".to_string())),
        favicon_url: Set(None),
        support_email: Set(Some("support@lunarafashion.in".to_string())),
        support_phone: Set(None),
        privacy_policy: Set(None),
        terms_condition: Set(None),
        return_refund_policy: Set(None),
        under_maintenance: Set(false),
        maintenance_message: Set(Some(
            "We are updating our boutique collections and will be back shortly.".to_string(),
        )),
        social_links: Set(Some(serde_json::json!([]))),
        admin_login_headline: Set(Some(
            "Manage woven collections, cut-length stock, and storefront routes".to_string(),
        )),
        admin_login_subtext: Set(None),
        admin_login_media: Set(Some(serde_json::json!([]))),
        updated_by: Set(None),
        created_at: Set(now),
        updated_at: Set(now),
        ..Default::default()
    };

    default_row
        .insert(db)
        .await
        .map_err(|e| map_db_error(e, "initializing site settings", false))
}

async fn model_to_dto(
    db: &sea_orm::DatabaseConnection,
    m: site_settings::Model,
) -> SiteSettingsDto {
    let updated_by_name = if let Some(aid) = m.updated_by {
        SuperAdmins::find_by_id(aid)
            .one(db)
            .await
            .ok()
            .flatten()
            .map(|a| a.username)
    } else {
        None
    };

    SiteSettingsDto {
        id: m.id,
        site_name: m.site_name,
        store_tagline: m.store_tagline,
        logo_url: m.logo_url,
        favicon_url: m.favicon_url,
        support_email: m.support_email,
        support_phone: m.support_phone,
        privacy_policy: m.privacy_policy,
        terms_condition: m.terms_condition,
        return_refund_policy: m.return_refund_policy,
        under_maintenance: m.under_maintenance,
        maintenance_message: m.maintenance_message,
        social_links: parse_social_links(m.social_links.as_ref()),
        admin_login_headline: m.admin_login_headline,
        admin_login_subtext: m.admin_login_subtext,
        admin_login_media: parse_login_media(m.admin_login_media.as_ref()),
        updated_by_id: m.updated_by,
        updated_by_name,
        created_at: m.created_at.to_rfc3339(),
        updated_at: m.updated_at.to_rfc3339(),
    }
}

/// GET /api/admin/auth/login-media — PUBLIC endpoint powering dynamic media on /console/login
pub async fn get_public_login_media(
    State(state): State<AppState>,
) -> Result<Json<PublicLoginMediaResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let s = ensure_settings_row(&state.db).await?;
    Ok(Json(PublicLoginMediaResponseDto {
        site_name: s.site_name,
        logo_url: s.logo_url,
        admin_login_headline: s.admin_login_headline,
        admin_login_subtext: s.admin_login_subtext,
        media: parse_login_media(s.admin_login_media.as_ref()),
    }))
}

/// GET /api/admin/settings
pub async fn get_site_settings(
    State(state): State<AppState>,
) -> Result<Json<SiteSettingsResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let s = ensure_settings_row(&state.db).await?;
    Ok(Json(SiteSettingsResponseDto {
        success: true,
        message: "Site settings loaded.".to_string(),
        settings: model_to_dto(&state.db, s).await,
    }))
}

#[derive(Debug, Default, Deserialize)]
struct SettingsJsonPayload {
    site_name: Option<String>,
    store_tagline: Option<String>,
    logo_url: Option<String>,
    favicon_url: Option<String>,
    support_email: Option<String>,
    support_phone: Option<String>,
    privacy_policy: Option<String>,
    terms_condition: Option<String>,
    return_refund_policy: Option<String>,
    under_maintenance: Option<bool>,
    maintenance_message: Option<String>,
    social_links: Option<Vec<SocialLinkItem>>,
    admin_login_headline: Option<String>,
    admin_login_subtext: Option<String>,
}

/// POST /api/admin/settings — Unified multipart/JSON upsert for singleton site settings
pub async fn upsert_site_settings(
    Extension(admin): Extension<super_admins::Model>,
    State(state): State<AppState>,
    req: Request,
) -> Result<Json<SiteSettingsResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let content_type = req
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_ascii_lowercase();

    let mut fields = SettingsJsonPayload::default();
    let mut uploaded_logo: Option<String> = None;
    let mut uploaded_favicon: Option<String> = None;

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
                "logo_file" => {
                    if field.file_name().is_some_and(|f| !f.trim().is_empty()) {
                        let (_, url) = save_catalog_media(field, "settings", false)
                            .await
                            .map_err(|m| bad_request(m, Some("logo_file")))?;
                        uploaded_logo = Some(url);
                    }
                }
                "favicon_file" => {
                    if field.file_name().is_some_and(|f| !f.trim().is_empty()) {
                        let (_, url) = save_catalog_media(field, "settings", false)
                            .await
                            .map_err(|m| bad_request(m, Some("favicon_file")))?;
                        uploaded_favicon = Some(url);
                    }
                }
                _ => {
                    let val = field
                        .text()
                        .await
                        .map_err(|e| bad_request(format!("Failed reading field '{name}': {e}"), Some(&name)))?;
                    match name.as_str() {
                        "site_name" => fields.site_name = Some(val),
                        "store_tagline" => fields.store_tagline = Some(val),
                        "logo_url" => fields.logo_url = Some(val),
                        "favicon_url" => fields.favicon_url = Some(val),
                        "support_email" => fields.support_email = Some(val),
                        "support_phone" => fields.support_phone = Some(val),
                        "privacy_policy" => fields.privacy_policy = Some(val),
                        "terms_condition" => fields.terms_condition = Some(val),
                        "return_refund_policy" => fields.return_refund_policy = Some(val),
                        "maintenance_message" => fields.maintenance_message = Some(val),
                        "admin_login_headline" => fields.admin_login_headline = Some(val),
                        "admin_login_subtext" => fields.admin_login_subtext = Some(val),
                        "under_maintenance" => {
                            fields.under_maintenance = Some(matches!(
                                val.trim().to_ascii_lowercase().as_str(),
                                "true" | "1" | "yes" | "on"
                            ));
                        }
                        "social_links" if !val.trim().is_empty() => {
                            let parsed: Vec<SocialLinkItem> =
                                serde_json::from_str(&val).map_err(|e| {
                                    bad_request(
                                        format!("Invalid social_links JSON: {e}"),
                                        Some("social_links"),
                                    )
                                })?;
                            fields.social_links = Some(parsed);
                        }
                        _ => {}
                    }
                }
            }
        }
    } else {
        let Json(body) = Json::<SettingsJsonPayload>::from_request(req, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid JSON payload: {e}"), None))?;
        fields = body;
    }

    let existing = ensure_settings_row(&state.db).await?;
    let mut active: site_settings::ActiveModel = existing.into();

    let clean_opt = |v: String| {
        let t = v.trim().to_string();
        if t.is_empty() { None } else { Some(t) }
    };

    if let Some(name) = fields.site_name {
        let trimmed = name.trim().to_string();
        if trimmed.is_empty() {
            return Err(bad_request("Site name cannot be empty.", Some("site_name")));
        }
        active.site_name = Set(trimmed);
    }
    if let Some(v) = fields.store_tagline {
        active.store_tagline = Set(clean_opt(v));
    }
    if let Some(url) = uploaded_logo {
        active.logo_url = Set(Some(url));
    } else if let Some(v) = fields.logo_url {
        active.logo_url = Set(clean_opt(v));
    }
    if let Some(url) = uploaded_favicon {
        active.favicon_url = Set(Some(url));
    } else if let Some(v) = fields.favicon_url {
        active.favicon_url = Set(clean_opt(v));
    }
    if let Some(v) = fields.support_email {
        active.support_email = Set(clean_opt(v));
    }
    if let Some(v) = fields.support_phone {
        active.support_phone = Set(clean_opt(v));
    }
    if let Some(v) = fields.privacy_policy {
        active.privacy_policy = Set(clean_opt(v));
    }
    if let Some(v) = fields.terms_condition {
        active.terms_condition = Set(clean_opt(v));
    }
    if let Some(v) = fields.return_refund_policy {
        active.return_refund_policy = Set(clean_opt(v));
    }
    if let Some(m) = fields.under_maintenance {
        active.under_maintenance = Set(m);
    }
    if let Some(v) = fields.maintenance_message {
        active.maintenance_message = Set(clean_opt(v));
    }
    if let Some(links) = fields.social_links {
        let json_val = serde_json::to_value(links)
            .map_err(|_| bad_request("Invalid social_links format.", Some("social_links")))?;
        active.social_links = Set(Some(json_val));
    }
    if let Some(v) = fields.admin_login_headline {
        active.admin_login_headline = Set(clean_opt(v));
    }
    if let Some(v) = fields.admin_login_subtext {
        active.admin_login_subtext = Set(clean_opt(v));
    }

    active.updated_by = Set(Some(admin.id));
    active.updated_at = Set(Utc::now().into());

    let updated = active
        .update(&state.db)
        .await
        .map_err(|e| map_db_error(e, "saving site settings", false))?;

    Ok(Json(SiteSettingsResponseDto {
        success: true,
        message: "Site settings saved successfully.".to_string(),
        settings: model_to_dto(&state.db, updated).await,
    }))
}

/// POST /api/admin/settings/maintenance — Dedicated maintenance mode toggle
pub async fn toggle_maintenance_mode(
    Extension(admin): Extension<super_admins::Model>,
    State(state): State<AppState>,
    Json(payload): Json<MaintenanceToggleDto>,
) -> Result<Json<SiteSettingsResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let existing = ensure_settings_row(&state.db).await?;
    let mut active: site_settings::ActiveModel = existing.into();
    active.under_maintenance = Set(payload.under_maintenance);
    if let Some(msg) = payload.maintenance_message {
        let t = msg.trim().to_string();
        active.maintenance_message = Set(if t.is_empty() { None } else { Some(t) });
    }
    active.updated_by = Set(Some(admin.id));
    active.updated_at = Set(Utc::now().into());

    let updated = active
        .update(&state.db)
        .await
        .map_err(|e| map_db_error(e, "toggling maintenance mode", false))?;

    Ok(Json(SiteSettingsResponseDto {
        success: true,
        message: if payload.under_maintenance {
            "Storefront maintenance mode ENABLED.".to_string()
        } else {
            "Storefront is now LIVE (maintenance mode disabled).".to_string()
        },
        settings: model_to_dto(&state.db, updated).await,
    }))
}

#[derive(Debug, Default, Deserialize)]
struct LoginMediaJsonPayload {
    id: Option<Uuid>,
    media_type: Option<String>,
    url: Option<String>,
    thumbnail_url: Option<String>,
    label: Option<String>,
    display_order: Option<i32>,
}

/// POST /api/admin/settings/login-media — Unified upsert for dynamic Admin Login image/video slides
pub async fn upsert_login_media(
    Extension(admin): Extension<super_admins::Model>,
    State(state): State<AppState>,
    req: Request,
) -> Result<Json<SiteSettingsResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let content_type = req
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_ascii_lowercase();

    let mut fields = LoginMediaJsonPayload::default();
    let mut uploaded_media: Option<(&'static str, String)> = None;
    let mut uploaded_thumb: Option<String> = None;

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
                "media_file" => {
                    if field.file_name().is_some_and(|f| !f.trim().is_empty()) {
                        let res = save_catalog_media(field, "settings/login", true)
                            .await
                            .map_err(|m| bad_request(m, Some("media_file")))?;
                        uploaded_media = Some(res);
                    }
                }
                "thumbnail_file" => {
                    if field.file_name().is_some_and(|f| !f.trim().is_empty()) {
                        let (_, url) = save_catalog_media(field, "settings/login", false)
                            .await
                            .map_err(|m| bad_request(m, Some("thumbnail_file")))?;
                        uploaded_thumb = Some(url);
                    }
                }
                _ => {
                    let val = field
                        .text()
                        .await
                        .map_err(|e| bad_request(format!("Failed reading '{name}': {e}"), Some(&name)))?;
                    let trimmed = val.trim().to_string();
                    match name.as_str() {
                        "id" if !trimmed.is_empty() => {
                            fields.id = Some(Uuid::parse_str(&trimmed).map_err(|_| {
                                bad_request("Invalid login media UUID.", Some("id"))
                            })?);
                        }
                        "media_type" => fields.media_type = Some(trimmed),
                        "url" => fields.url = Some(trimmed),
                        "thumbnail_url" => fields.thumbnail_url = Some(trimmed),
                        "label" => fields.label = Some(trimmed),
                        "display_order" if !trimmed.is_empty() => {
                            fields.display_order = Some(trimmed.parse::<i32>().map_err(|_| {
                                bad_request("Display order must be an integer.", Some("display_order"))
                            })?);
                        }
                        _ => {}
                    }
                }
            }
        }
    } else {
        let Json(body) = Json::<LoginMediaJsonPayload>::from_request(req, &state)
            .await
            .map_err(|e| bad_request(format!("Invalid JSON payload: {e}"), None))?;
        fields = body;
    }

    let existing = ensure_settings_row(&state.db).await?;
    let mut list = parse_login_media(existing.admin_login_media.as_ref());

    if let Some(target_id) = fields.id {
        let Some(pos) = list.iter().position(|item| item.id == target_id) else {
            return Err(not_found("Login media slide not found."));
        };
        if let Some((kind, url)) = uploaded_media {
            list[pos].media_type = kind.to_string();
            list[pos].url = url;
        } else if let Some(u) = fields.url.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
            list[pos].url = u;
            if let Some(mt) = fields.media_type {
                list[pos].media_type = if mt.eq_ignore_ascii_case("video") { "video" } else { "image" }.to_string();
            }
        } else if let Some(mt) = fields.media_type {
            list[pos].media_type = if mt.eq_ignore_ascii_case("video") { "video" } else { "image" }.to_string();
        }
        if let Some(th) = uploaded_thumb {
            list[pos].thumbnail_url = Some(th);
        } else if let Some(th) = fields.thumbnail_url {
            let t = th.trim().to_string();
            list[pos].thumbnail_url = if t.is_empty() { None } else { Some(t) };
        }
        if let Some(lbl) = fields.label {
            let t = lbl.trim().to_string();
            list[pos].label = if t.is_empty() { None } else { Some(t) };
        }
        if let Some(order) = fields.display_order {
            list[pos].display_order = order.max(0);
        }
    } else {
        let (kind, url) = if let Some((k, u)) = uploaded_media {
            (k.to_string(), u)
        } else if let Some(u) = fields.url.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
            let mt = fields
                .media_type
                .as_deref()
                .map(|m| if m.eq_ignore_ascii_case("video") { "video" } else { "image" })
                .unwrap_or_else(|| {
                    let l = u.to_ascii_lowercase();
                    if l.ends_with(".mp4") || l.ends_with(".webm") || l.ends_with(".mov") {
                        "video"
                    } else {
                        "image"
                    }
                });
            (mt.to_string(), u)
        } else {
            return Err(bad_request(
                "Upload an image/video file or supply a media URL.",
                Some("media_file"),
            ));
        };

        let next_order = fields.display_order.unwrap_or_else(|| {
            list.iter()
                .map(|m| m.display_order)
                .max()
                .unwrap_or(0)
                .saturating_add(1)
        });
        list.push(LoginMediaItem {
            id: Uuid::new_v4(),
            media_type: kind,
            url,
            thumbnail_url: uploaded_thumb.or_else(|| {
                fields
                    .thumbnail_url
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
            }),
            label: fields
                .label
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty()),
            display_order: next_order.max(0),
        });
    }

    list.sort_by_key(|m| m.display_order);
    let json_val = serde_json::to_value(&list)
        .map_err(|_| bad_request("Failed serializing login media.", None))?;

    let mut active: site_settings::ActiveModel = existing.into();
    active.admin_login_media = Set(Some(json_val));
    active.updated_by = Set(Some(admin.id));
    active.updated_at = Set(Utc::now().into());

    let updated = active
        .update(&state.db)
        .await
        .map_err(|e| map_db_error(e, "saving admin login media", false))?;

    Ok(Json(SiteSettingsResponseDto {
        success: true,
        message: "Admin login media saved.".to_string(),
        settings: model_to_dto(&state.db, updated).await,
    }))
}

/// POST /api/admin/settings/login-media/reorder
pub async fn reorder_login_media(
    Extension(admin): Extension<super_admins::Model>,
    State(state): State<AppState>,
    Json(payload): Json<ReorderLoginMediaDto>,
) -> Result<Json<SiteSettingsResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let existing = ensure_settings_row(&state.db).await?;
    let mut list = parse_login_media(existing.admin_login_media.as_ref());

    for (idx, id) in payload.ordered_ids.iter().enumerate() {
        if let Some(item) = list.iter_mut().find(|m| m.id == *id) {
            item.display_order = (idx + 1) as i32;
        }
    }
    list.sort_by_key(|m| m.display_order);

    let json_val = serde_json::to_value(&list)
        .map_err(|_| bad_request("Failed serializing login media order.", None))?;

    let mut active: site_settings::ActiveModel = existing.into();
    active.admin_login_media = Set(Some(json_val));
    active.updated_by = Set(Some(admin.id));
    active.updated_at = Set(Utc::now().into());

    let updated = active
        .update(&state.db)
        .await
        .map_err(|e| map_db_error(e, "reordering login media", false))?;

    Ok(Json(SiteSettingsResponseDto {
        success: true,
        message: "Login media order updated.".to_string(),
        settings: model_to_dto(&state.db, updated).await,
    }))
}

/// DELETE /api/admin/settings/login-media/{media_id}
pub async fn delete_login_media(
    Extension(admin): Extension<super_admins::Model>,
    State(state): State<AppState>,
    Path(media_id): Path<Uuid>,
) -> Result<Json<SiteSettingsResponseDto>, (StatusCode, Json<ApiErrorResponse>)> {
    let existing = ensure_settings_row(&state.db).await?;
    let mut list = parse_login_media(existing.admin_login_media.as_ref());
    let before = list.len();
    list.retain(|m| m.id != media_id);
    if list.len() == before {
        return Err(not_found("Login media slide not found."));
    }

    let json_val = serde_json::to_value(&list)
        .map_err(|_| bad_request("Failed serializing login media.", None))?;

    let mut active: site_settings::ActiveModel = existing.into();
    active.admin_login_media = Set(Some(json_val));
    active.updated_by = Set(Some(admin.id));
    active.updated_at = Set(Utc::now().into());

    let updated = active
        .update(&state.db)
        .await
        .map_err(|e| map_db_error(e, "removing login media", true))?;

    Ok(Json(SiteSettingsResponseDto {
        success: true,
        message: "Login media slide removed.".to_string(),
        settings: model_to_dto(&state.db, updated).await,
    }))
}
