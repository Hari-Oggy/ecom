use axum::{
    middleware,
    routing::{delete, get, post, put},
    Router,
};

use crate::handlers::{self, users::AppState};

pub fn seo_routes(state: AppState) -> Router<AppState> {
    let public_routes = Router::new()
        .route("/", get(handlers::seo::get_seo_by_path))
        .route("/{id}", get(handlers::seo::get_seo_by_id))
        .route("/entity/{type}/{id}", get(handlers::seo::get_seo_by_entity));

    let admin_routes = Router::new()
        .route("/", post(handlers::seo::create_seo))
        .route("/{id}", put(handlers::seo::update_seo))
        .route("/{id}", delete(handlers::seo::delete_seo))
        .route("/upload-image", post(handlers::seo::upload_seo_image))
        .route_layer(middleware::from_fn_with_state(
            state,
            handlers::middleware::super_admin_guard,
        ));

    public_routes.merge(admin_routes)
}
