use axum::{routing::get, Router};

use crate::handlers::{self, users::AppState};

pub fn productRoutes() -> Router<AppState> {
    Router::new()
        // .route("/", get(handlers::seo::get_seo_by_path))
        // .route("/entity/{type}/{id}", get(handlers::seo::get_seo_by_entity))
}
