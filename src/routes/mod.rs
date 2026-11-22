pub mod protected_routes;
pub mod public_routes;
pub mod seo_routes;
pub mod urls;

pub use protected_routes::protected_routes;
pub use public_routes::auth_routes;
pub use seo_routes::seo_routes;
pub use urls::productRoutes;
