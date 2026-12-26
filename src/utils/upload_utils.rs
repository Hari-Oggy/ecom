use axum::extract::multipart::Field;
use chrono::Utc;
use std::path::Path as StdPath;
use tokio::fs;
use uuid::Uuid;

const MAX_IMAGE_BYTES: usize = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES: usize = 50 * 1024 * 1024; // 50 MB

fn is_valid_image_magic(bytes: &[u8], ext: &str) -> bool {
    if bytes.len() < 4 {
        return false;
    }
    match ext {
        "jpg" | "jpeg" => bytes.starts_with(&[0xFF, 0xD8, 0xFF]),
        "png" => bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]),
        "gif" => bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a"),
        "webp" => bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP",
        "avif" => bytes.len() >= 12 && bytes[4..12].windows(4).any(|w| w == b"ftyp"),
        _ => false,
    }
}

fn is_valid_video_magic(bytes: &[u8], ext: &str) -> bool {
    if bytes.len() < 12 {
        return false;
    }
    match ext {
        "mp4" | "mov" => &bytes[4..8] == b"ftyp" || bytes[4..12].windows(4).any(|w| w == b"moov" || w == b"mdat"),
        "webm" => bytes.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]),
        _ => false,
    }
}

/// Validates and stores an uploaded image or video file under `media/{subdir}/`,
/// returning `("image" | "video", "/media/{subdir}/{filename}")`.
pub async fn save_catalog_media(
    field: Field<'_>,
    subdir: &str,
    allow_video: bool,
) -> Result<(&'static str, String), String> {
    let original_name = field.file_name().unwrap_or("upload.bin").to_string();
    let ext = StdPath::new(&original_name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    let image_exts = ["jpg", "jpeg", "png", "webp", "gif", "avif"];
    let video_exts = ["mp4", "webm", "mov"];

    let media_type = if image_exts.contains(&ext.as_str()) {
        "image"
    } else if allow_video && video_exts.contains(&ext.as_str()) {
        "video"
    } else {
        return Err(if allow_video {
            format!(
                "Unsupported file format '.{ext}'. Allowed images: jpg, jpeg, png, webp, gif, avif. Allowed videos: mp4, webm, mov."
            )
        } else {
            format!(
                "Unsupported image format '.{ext}'. Allowed: jpg, jpeg, png, webp, gif, avif."
            )
        });
    };

    let bytes = field
        .bytes()
        .await
        .map_err(|e| format!("Failed to read uploaded file data: {e}"))?;

    if bytes.is_empty() {
        return Err("Uploaded file is empty.".to_string());
    }

    let max_bytes = if media_type == "video" {
        MAX_VIDEO_BYTES
    } else {
        MAX_IMAGE_BYTES
    };
    if bytes.len() > max_bytes {
        return Err(format!(
            "Uploaded {media_type} exceeds maximum size limit ({} MB).",
            max_bytes / (1024 * 1024)
        ));
    }

    let valid = if media_type == "video" {
        is_valid_video_magic(&bytes, &ext)
    } else {
        is_valid_image_magic(&bytes, &ext)
    };
    if !valid {
        return Err(format!(
            "Uploaded file content does not match a valid .{ext} {media_type}."
        ));
    }

    let clean_subdir = subdir.trim_matches('/');
    let dir_path = format!("media/{clean_subdir}");
    fs::create_dir_all(&dir_path)
        .await
        .map_err(|e| format!("Failed to prepare upload directory: {e}"))?;

    let file_name = format!(
        "{}-{}.{}",
        Utc::now().timestamp_millis(),
        Uuid::new_v4().simple(),
        ext
    );
    let disk_path = format!("{dir_path}/{file_name}");
    fs::write(&disk_path, &bytes)
        .await
        .map_err(|e| format!("Failed to save uploaded file: {e}"))?;

    Ok((media_type, format!("/media/{clean_subdir}/{file_name}")))
}
