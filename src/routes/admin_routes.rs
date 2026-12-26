use axum::{
    extract::DefaultBodyLimit,
    middleware,
    routing::{delete, get, post},
    Router,
};

use crate::handlers::{self, users::AppState};

pub fn admin_auth_routes(state: AppState) -> Router<AppState> {
    let public = Router::new()
        .route("/login", post(handlers::admin_auth::admin_panel_login))
        .route("/logout", post(handlers::admin_auth::admin_logout))
        .route("/google", get(handlers::admin_auth::admin_google_login))
        .route(
            "/google/callback",
            get(handlers::admin_auth::admin_google_callback),
        )
        .route(
            "/forgot-password",
            post(handlers::admin_auth::admin_forgot_password),
        )
        .route("/verify-otp", post(handlers::admin_auth::admin_verify_otp))
        .route(
            "/reset-password",
            post(handlers::admin_auth::admin_reset_password),
        )
        // Public dynamic media for the Admin Login screen (no auth required)
        .route(
            "/login-media",
            get(handlers::admin_settings::get_public_login_media),
        );

    let protected = Router::new()
        .route("/me", get(handlers::admin_auth::admin_me))
        .route(
            "/change-password",
            post(handlers::admin_dashboard::change_admin_password),
        )
        .route_layer(middleware::from_fn_with_state(
            state,
            handlers::middleware::super_admin_guard,
        ));

    public.merge(protected)
}

pub fn admin_api_routes(state: AppState) -> Router<AppState> {
    Router::new()
        .route("/dashboard", get(handlers::admin_dashboard::get_dashboard))
        .route(
            "/notifications",
            get(handlers::admin_dashboard::get_admin_notifications),
        )
        .route(
            "/notifications/read-all",
            post(handlers::admin_dashboard::mark_all_notifications_read),
        )
        .route(
            "/notifications/{id}/read",
            post(handlers::admin_dashboard::mark_notification_read),
        )
        .route(
            "/reviews/{id}/moderate",
            post(handlers::admin_dashboard::moderate_review),
        )
        .route(
            "/enquiries/{id}/status",
            post(handlers::admin_dashboard::update_enquiry_status),
        )
        // Catalog: Products (unified upsert POST + paginated GET + archive + delete)
        .route(
            "/products",
            get(handlers::admin_catalog::list_products)
                .post(handlers::admin_catalog::upsert_product)
                .layer(DefaultBodyLimit::max(60 * 1024 * 1024)),
        )
        .route(
            "/products/bulk-delete",
            post(handlers::admin_catalog::bulk_delete_products),
        )
        .route(
            "/products/{id}",
            get(handlers::admin_catalog::get_product_detail)
                .delete(handlers::admin_catalog::delete_product),
        )
        .route(
            "/products/{id}/archive",
            post(handlers::admin_catalog::set_product_active),
        )
        // Variants (unified upsert POST + bulk stock save + delete)
        .route(
            "/variants",
            post(handlers::admin_catalog::upsert_variant),
        )
        .route(
            "/variants/bulk-stock",
            post(handlers::admin_catalog::bulk_update_variant_stock),
        )
        .route(
            "/variants/{id}",
            delete(handlers::admin_catalog::delete_variant),
        )
        // Categories (unified upsert POST + paginated GET + delete)
        .route(
            "/categories",
            get(handlers::admin_catalog::list_categories)
                .post(handlers::admin_catalog::upsert_category)
                .layer(DefaultBodyLimit::max(60 * 1024 * 1024)),
        )
        .route(
            "/categories/{id}",
            delete(handlers::admin_catalog::delete_category),
        )
        // Dynamic Fabric Types (unified upsert POST + paginated GET + delete)
        .route(
            "/fabric-types",
            get(handlers::admin_catalog::list_fabric_types)
                .post(handlers::admin_catalog::upsert_fabric_type),
        )
        .route(
            "/fabric-types/{id}",
            delete(handlers::admin_catalog::delete_fabric_type),
        )
        // Orders & Payments (idempotent upsert POST + locked verify/dispatch + CSV export)
        .route(
            "/orders",
            get(handlers::admin_orders::list_orders)
                .post(handlers::admin_orders::upsert_order)
                .layer(DefaultBodyLimit::max(15 * 1024 * 1024)),
        )
        .route(
            "/orders/lookup-options",
            get(handlers::admin_orders::get_order_lookup_options),
        )
        .route(
            "/orders/export",
            get(handlers::admin_orders::export_orders_csv),
        )
        .route(
            "/orders/bulk-status",
            post(handlers::admin_orders::bulk_update_order_status),
        )
        .route(
            "/orders/{id}",
            get(handlers::admin_orders::get_order_detail),
        )
        .route(
            "/orders/{id}/verify-payment",
            post(handlers::admin_orders::verify_order_payment)
                .layer(DefaultBodyLimit::max(15 * 1024 * 1024)),
        )
        .route(
            "/orders/{id}/dispatch",
            post(handlers::admin_orders::dispatch_order),
        )
        // Customers (users + user_addresses, unified upsert POST, safe RESTRICT delete)
        .route(
            "/customers",
            get(handlers::admin_customers::list_customers)
                .post(handlers::admin_customers::upsert_customer),
        )
        .route(
            "/customers/addresses",
            post(handlers::admin_customers::upsert_customer_address),
        )
        .route(
            "/customers/addresses/{id}",
            delete(handlers::admin_customers::delete_customer_address),
        )
        .route(
            "/customers/{id}",
            get(handlers::admin_customers::get_customer_detail)
                .delete(handlers::admin_customers::delete_customer),
        )
        .route(
            "/customers/{id}/status",
            post(handlers::admin_customers::set_customer_status),
        )
        // Reviews & Enquiries (paginated GET, unified upsert POST, bulk review moderation)
        .route(
            "/reviews",
            get(handlers::admin_engagement::list_reviews)
                .post(handlers::admin_engagement::upsert_review),
        )
        .route(
            "/reviews/bulk-moderate",
            post(handlers::admin_engagement::bulk_moderate_reviews),
        )
        .route(
            "/reviews/{id}",
            delete(handlers::admin_engagement::delete_review),
        )
        .route(
            "/enquiries",
            get(handlers::admin_engagement::list_enquiries)
                .post(handlers::admin_engagement::upsert_enquiry),
        )
        .route(
            "/enquiries/{id}",
            delete(handlers::admin_engagement::delete_enquiry),
        )
        // Banners (permanent & scheduled, desktop & mobile image/video + video poster thumbnails)
        .route(
            "/banners",
            get(handlers::admin_banners::list_banners)
                .post(handlers::admin_banners::upsert_banner)
                .layer(DefaultBodyLimit::max(120 * 1024 * 1024)),
        )
        .route(
            "/banners/reorder",
            post(handlers::admin_banners::reorder_banners),
        )
        .route(
            "/banners/{id}",
            delete(handlers::admin_banners::delete_banner),
        )
        .route(
            "/banners/{id}/toggle",
            post(handlers::admin_banners::toggle_banner_active),
        )
        .route(
            "/banners/{id}/duplicate",
            post(handlers::admin_banners::duplicate_banner),
        )
        // SEO & Storefront CMS (unified multipart/JSON upsert + paginated GET + health scoring)
        .route(
            "/seo",
            get(handlers::admin_seo::list_seo_routes)
                .post(handlers::admin_seo::upsert_seo_route)
                .layer(DefaultBodyLimit::max(15 * 1024 * 1024)),
        )
        .route(
            "/seo/{id}",
            delete(handlers::admin_seo::delete_seo_route),
        )
        // Site Settings (singleton brand, maintenance mode toggle, policies, social links, login media)
        .route(
            "/settings",
            get(handlers::admin_settings::get_site_settings)
                .post(handlers::admin_settings::upsert_site_settings)
                .layer(DefaultBodyLimit::max(15 * 1024 * 1024)),
        )
        .route(
            "/settings/maintenance",
            post(handlers::admin_settings::toggle_maintenance_mode),
        )
        .route(
            "/settings/login-media",
            post(handlers::admin_settings::upsert_login_media)
                .layer(DefaultBodyLimit::max(60 * 1024 * 1024)),
        )
        .route(
            "/settings/login-media/reorder",
            post(handlers::admin_settings::reorder_login_media),
        )
        .route(
            "/settings/login-media/{media_id}",
            delete(handlers::admin_settings::delete_login_media),
        )
        .route_layer(middleware::from_fn_with_state(
            state,
            handlers::middleware::super_admin_guard,
        ))
}
