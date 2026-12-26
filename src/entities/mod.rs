pub mod prelude;

pub mod banners;
pub mod cart_items;
pub mod carts;
pub mod enquiries;
pub mod fabric_types;
pub mod notifications;
pub mod order_items;
pub mod orders;
pub mod otp_verifications;
pub mod payments;
pub mod product_categories;
pub mod product_media;
pub mod product_variants;
pub mod products;
pub mod reviews;
pub mod seo_metadata;
pub mod site_settings;
pub mod super_admins;
pub mod user_addresses;
pub mod users;
pub mod wishlist_items;
pub mod wishlists;

seaography::register_entity_modules!([
    banners,
    cart_items,
    carts,
    enquiries,
    fabric_types,
    notifications,
    order_items,
    orders,
    otp_verifications,
    payments,
    product_categories,
    product_media,
    product_variants,
    products,
    reviews,
    seo_metadata,
    site_settings,
    super_admins,
    user_addresses,
    users,
    wishlist_items,
    wishlists,
]);
