pub mod admin_routes;
pub mod protected_routes;
pub mod public_routes;
pub mod seo_routes;

pub use admin_routes::{admin_api_routes, admin_auth_routes};
pub use protected_routes::protected_routes;
pub use public_routes::auth_routes;
pub use seo_routes::seo_routes;
