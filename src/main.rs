mod dtos;
mod entities;
mod handlers;
mod routes;
mod utils;

use axum::{
    routing::{get, post},
    Extension, Router,
};
use handlers::users::{create_admin_oauth_client, create_oauth_client, AppState};
use migration::MigratorTrait;
use sea_orm::Database;
use sea_orm_pro::ConfigParser;
use std::env;
use std::sync::Arc;
use tower_http::services::{ServeDir, ServeFile};
use tower_sessions::{
    cookie::{time::Duration, SameSite},
    ExpiredDeletion, Expiry, SessionManagerLayer,
};
use tower_sessions_sqlx_store::{sqlx::PgPool, PostgresStore};
use tracing::info;

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();

    // TRACING
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "cloth_ecom_matrial=debug,tower_http=debug".into()),
        )
        .init();

    let db_url = env::var("DATABASE_URL").expect("DATABASE_URL must be set");

    // 1. SeaORM Database Connection
    let db = Database::connect(&db_url)
        .await
        .expect("Failed to connect to postgres");
    info!("Database connection established");

    // 2. Run Database Migrations Automatically
    migration::Migrator::up(&db, None)
        .await
        .expect("Failed to run database migrations");
    info!("Database migrations applied successfully");

    // Seed default SuperAdmin if table is empty
    {
        use sea_orm::{ActiveModelTrait, EntityTrait, PaginatorTrait, Set};
        let admin_count = entities::prelude::SuperAdmins::find()
            .count(&db)
            .await
            .unwrap_or(0);
        if admin_count == 0 {
            let hashed_pw = utils::auth_utils::hash_password("admin123")
                .expect("Failed to hash default admin password");
            let default_admin = entities::super_admins::ActiveModel {
                username: Set("admin".to_string()),
                email: Set("admin@clothstore.com".to_string()),
                password: Set(hashed_pw.clone()),
                created_at: Set(chrono::Utc::now().into()),
                updated_at: Set(chrono::Utc::now().into()),
                ..Default::default()
            };
            let _ = default_admin.insert(&db).await;

            let hareesh_admin = entities::super_admins::ActiveModel {
                username: Set("hareesh".to_string()),
                email: Set("hareesh@gmail.com".to_string()),
                password: Set(hashed_pw),
                created_at: Set(chrono::Utc::now().into()),
                updated_at: Set(chrono::Utc::now().into()),
                ..Default::default()
            };
            let _ = hareesh_admin.insert(&db).await;
            info!("Default SuperAdmins initialized (admin and hareesh)");
        }
    }

    // 3. Setup PostgreSQL Session Store for tower-sessions (like django_session)
    let pg_pool = PgPool::connect(&db_url)
        .await
        .expect("Failed to connect SQLx pool for sessions");

    let session_store = PostgresStore::new(pg_pool);
    session_store
        .migrate()
        .await
        .expect("Failed to auto-migrate session table in PostgreSQL");

    // Spawn background task to delete expired sessions every 10 minutes
    tokio::task::spawn(
        session_store
            .clone()
            .continuously_delete_expired(tokio::time::Duration::from_secs(600)),
    );

    // 4. Hardened Security Session Layer (HttpOnly, SameSite, Inactivity Expiry)
    let is_production = env::var("APP_ENV").unwrap_or_default() == "production";
    let session_layer = SessionManagerLayer::new(session_store)
        .with_name("ecommerce_session")
        .with_http_only(true) // Protects from XSS
        .with_same_site(SameSite::Lax) // Protects from CSRF
        .with_secure(is_production) // HTTPS in production, works on localhost in dev
        .with_expiry(Expiry::OnInactivity(Duration::days(14))); // Auto-login alive for 14 days of activity

    let oauth_client = Arc::new(create_oauth_client());
    let admin_oauth_client = Arc::new(create_admin_oauth_client());
    let jwt_secret = env::var("JWT_SECRET")
        .unwrap_or_else(|_| "super-secret-jwt-key-change-in-production-123456".to_string());
    let otp_hmac_secret = match env::var("OTP_HMAC_SECRET") {
        Ok(secret) if !secret.trim().is_empty() => secret,
        _ => {
            if is_production {
                tracing::warn!("OTP_HMAC_SECRET is not set; using derived fallback. Set OTP_HMAC_SECRET in production!");
            }
            format!("lunara-otp-hmac:{jwt_secret}")
        }
    };
    let admin_panel_url = env::var("ADMIN_PANEL_URL")
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| "/console".to_string());
    let storefront_url = env::var("STOREFRONT_URL")
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| "http://localhost:3001".to_string());
    let smtp_config = utils::email_utils::SmtpConfig::from_env();
    if smtp_config.is_some() {
        info!("SMTP email delivery configured for admin OTP resets");
    } else {
        tracing::warn!("EMAIL_HOST_USER / EMAIL_HOST_PASSWORD not configured; admin OTP emails disabled");
    }

    // 5. Build Seaography GraphQL Schema for SeaORM Pro Admin
    let graphql_schema = handlers::graphql::build_graphql_schema(db.clone())
        .expect("Failed to build Seaography GraphQL schema");
    let graphql_schema: Arc<async_graphql::dynamic::Schema> = Arc::new(graphql_schema);

    let state = AppState {
        db,
        oauth_client,
        admin_oauth_client,
        jwt_secret,
        otp_hmac_secret,
        admin_panel_url,
        storefront_url,
        smtp_config,
        graphql_schema,
    };

    // Load SeaORM Pro Admin Configuration from pro_admin/
    let pro_config = ConfigParser::new()
        .load_config("pro_admin")
        .expect("Failed to load SeaORM Pro admin configuration");
    let mut pro_config_json = serde_json::to_value(&pro_config)
        .expect("Failed to serialize SeaORM Pro config");

    // Explicitly set rbac.enable = false so SeaORM Pro React frontend does not filter out tables
    if let Some(site) = pro_config_json.get_mut("site").and_then(|s| s.as_object_mut()) {
        site.insert(
            "rbac".to_string(),
            serde_json::json!({
                "enable": false
            }),
        );
    }

    let shared_pro_config = Arc::new(pro_config_json);

    // Ensure media directories exist for uploads
    tokio::fs::create_dir_all("media/seo").await.ok();

    // Static service for SeaORM Pro Admin SPA frontend (raw DB backup at /admin)
    let admin_spa = ServeDir::new("assets/admin")
        .fallback(ServeFile::new("assets/admin/index.html"));

    // Static service for Lunara Fashion Custom Admin Console (React + Vite build at /console)
    // Serve hashed assets WITHOUT HTML fallback so missing bundles return 404 instead of text/html.
    let console_assets = ServeDir::new("admin/dist/assets");
    let console_spa = Router::new()
        .nest_service("/assets", console_assets)
        .fallback_service(
            ServeDir::new("admin/dist").fallback(ServeFile::new("admin/dist/index.html")),
        )
        .layer(axum::middleware::map_response(
            |mut resp: axum::response::Response| async move {
                let is_html = resp
                    .headers()
                    .get(axum::http::header::CONTENT_TYPE)
                    .and_then(|v| v.to_str().ok())
                    .is_some_and(|ct| ct.contains("text/html"));
                if is_html {
                    resp.headers_mut().insert(
                        axum::http::header::CACHE_CONTROL,
                        axum::http::HeaderValue::from_static("no-cache, must-revalidate"),
                    );
                }
                resp
            },
        ));

    // Static service for user-uploaded media files (like Django MEDIA_URL /media/)
    let media_service = ServeDir::new("media");

    // Assemble modular routes with session layer & SeaORM Pro admin routes
    let app = Router::new()
        .nest(
            "/api/auth",
            routes::auth_routes()
                .route("/login", post(handlers::admin::admin_login))
                .merge(routes::protected_routes(state.clone())),
        )
        .nest("/api/admin/auth", routes::admin_auth_routes(state.clone()))
        .nest("/api/admin", routes::admin_api_routes(state.clone()))
        .nest("/api/seo", routes::seo_routes(state.clone()))
        .route(
            "/api/storefront/config",
            get(handlers::users::get_storefront_config),
        )
        .route(
            "/api/storefront/home",
            get(handlers::storefront::get_home_data),
        )
        .route(
            "/api/storefront/products",
            get(handlers::storefront::list_public_products),
        )
        .route(
            "/api/storefront/products/{slug}",
            get(handlers::storefront::get_product_detail),
        )
        .route(
            "/api/storefront/policies",
            get(handlers::storefront::get_public_policies),
        )
        .route(
            "/api/storefront/enquiries",
            post(handlers::storefront::create_public_enquiry),
        )
        .nest(
            "/api/storefront",
            Router::new()
                .route("/cart", get(handlers::storefront_account::get_cart))
                .route(
                    "/cart/items",
                    post(handlers::storefront_account::add_cart_item),
                )
                .route(
                    "/cart/items/{id}",
                    axum::routing::patch(handlers::storefront_account::update_cart_item)
                        .delete(handlers::storefront_account::remove_cart_item),
                )
                .route("/wishlist", get(handlers::storefront_account::get_wishlist))
                .route(
                    "/wishlist/items",
                    post(handlers::storefront_account::add_wishlist_item),
                )
                .route(
                    "/wishlist/items/{product_id}",
                    axum::routing::delete(handlers::storefront_account::remove_wishlist_item),
                )
                .route(
                    "/addresses",
                    get(handlers::storefront_account::list_addresses)
                        .post(handlers::storefront_account::upsert_address),
                )
                .route(
                    "/addresses/{id}",
                    axum::routing::delete(handlers::storefront_account::delete_address),
                )
                .route(
                    "/checkout",
                    post(handlers::storefront_account::checkout)
                        .layer(axum::extract::DefaultBodyLimit::max(10 * 1024 * 1024)),
                )
                .route(
                    "/orders",
                    get(handlers::storefront_account::list_my_orders),
                )
                .route(
                    "/orders/{order_number}",
                    get(handlers::storefront_account::get_my_order),
                )
                .route(
                    "/reviews",
                    post(handlers::storefront_account::submit_review),
                )
                .route(
                    "/my-enquiries",
                    get(handlers::storefront_account::list_my_enquiries),
                )
                .route_layer(axum::middleware::from_fn_with_state(
                    state.clone(),
                    handlers::middleware::auth_guard,
                )),
        )
        // SeaORM Pro Admin API endpoints (protected by super_admin_guard)
        .route("/api/admin/config", get(handlers::admin::admin_config))
        .route(
            "/api/user/current",
            get(handlers::admin::current_admin).route_layer(axum::middleware::from_fn_with_state(
                state.clone(),
                handlers::middleware::super_admin_guard,
            )),
        )
        // Seaography GraphQL endpoint queried by SeaORM Pro Admin panel (SuperAdmin only)
        .route(
            "/api/graphql",
            get(handlers::graphql::graphql_playground)
                .post(handlers::graphql::graphql_handler)
                .route_layer(axum::middleware::from_fn_with_state(
                    state.clone(),
                    handlers::middleware::super_admin_guard,
                )),
        )
        // Serve Lunara Fashion Custom Admin Console at /console
        .nest("/console", console_spa)
        // Serve SeaORM Pro frontend at /admin
        .nest_service("/admin", admin_spa)
        // Serve uploaded media at /media
        .nest_service("/media", media_service)
        .layer(Extension(shared_pro_config))
        .layer(session_layer)
        .with_state(state);

    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000")
        .await
        .expect("Failed to bind port 3000");
    info!("Server running on http://localhost:3000");

    axum::serve(listener, app).await.expect("Server error");
}
