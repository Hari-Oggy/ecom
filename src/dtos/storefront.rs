use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublicSocialLinkDto {
    pub platform: String,
    pub url: String,
    #[serde(default)]
    pub handle: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PublicStoreConfigDto {
    pub site_name: String,
    pub store_tagline: Option<String>,
    pub logo_url: Option<String>,
    pub favicon_url: Option<String>,
    pub support_email: Option<String>,
    pub support_phone: Option<String>,
    pub under_maintenance: bool,
    pub maintenance_message: Option<String>,
    pub social_links: Vec<PublicSocialLinkDto>,
}

#[derive(Debug, Serialize)]
pub struct PublicBannerDto {
    pub id: Uuid,
    pub title: Option<String>,
    pub subtitle: Option<String>,
    pub image_video: String,
    pub media_type: String,
    pub thumbnail_url: Option<String>,
    pub mobile_image_video: Option<String>,
    pub mobile_media_type: Option<String>,
    pub mobile_thumbnail_url: Option<String>,
    pub redirect_url: Option<String>,
    pub cta_label: Option<String>,
    pub display_order: i32,
}

#[derive(Debug, Serialize)]
pub struct PublicCategoryDto {
    pub id: Uuid,
    pub title: String,
    pub subtitle: Option<String>,
    pub slug: String,
    pub image_video: Option<String>,
    pub product_count: usize,
}

#[derive(Debug, Serialize)]
pub struct PublicFabricTypeDto {
    pub id: Uuid,
    pub name: String,
    pub sku_prefix: String,
    pub gsm_care_note: Option<String>,
    pub product_count: usize,
}

#[derive(Debug, Serialize)]
pub struct PublicSwatchDto {
    pub color_name: Option<String>,
    pub color_hex: String,
}

#[derive(Debug, Serialize)]
pub struct PublicProductCardDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub image_url: String,
    pub fabric_type: Option<String>,
    pub category_title: Option<String>,
    pub category_slug: Option<String>,
    pub mrp: f64,
    pub sale_price: f64,
    pub mrp_display: String,
    pub sale_price_display: String,
    pub discount_percent: i32,
    pub dimensions_label: Option<String>,
    pub variant_count: usize,
    pub in_stock: bool,
    pub total_stock: i32,
    pub swatches: Vec<PublicSwatchDto>,
    pub avg_rating: Option<f64>,
    pub review_count: usize,
}

#[derive(Debug, Serialize)]
pub struct PublicReviewDto {
    pub id: Uuid,
    pub product_name: String,
    pub product_slug: String,
    pub customer_name: String,
    pub rating: i32,
    pub comment: String,
    pub is_verified_purchase: bool,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct PublicSeoDto {
    pub meta_title: Option<String>,
    pub meta_description: Option<String>,
    pub og_image_url: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct StorefrontHomeResponseDto {
    pub config: PublicStoreConfigDto,
    pub banners: Vec<PublicBannerDto>,
    pub categories: Vec<PublicCategoryDto>,
    pub fabric_types: Vec<PublicFabricTypeDto>,
    pub featured_products: Vec<PublicProductCardDto>,
    pub reviews: Vec<PublicReviewDto>,
    pub seo: Option<PublicSeoDto>,
}

#[derive(Debug, Deserialize)]
pub struct CreatePublicEnquiryDto {
    pub enquiry_type: Option<String>,
    pub product_id: Option<Uuid>,
    pub name: String,
    pub email: String,
    pub phone: Option<String>,
    pub subject: String,
    pub message: String,
}

#[derive(Debug, Serialize)]
pub struct PublicEnquiryResponseDto {
    pub success: bool,
    pub message: String,
    pub id: Uuid,
}

// ---------------------------------------------------------------------------
// Collection Catalog (/api/storefront/products)
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
pub struct StorefrontProductsQueryDto {
    pub q: Option<String>,
    pub category: Option<String>,
    pub fabric: Option<String>,
    pub min_price: Option<f64>,
    pub max_price: Option<f64>,
    pub in_stock: Option<bool>,
    pub sort: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct PublicPaginationDto {
    pub page: u64,
    pub limit: u64,
    pub total: u64,
    pub total_pages: u64,
}

#[derive(Debug, Serialize)]
pub struct PublicPriceRangeDto {
    pub min: f64,
    pub max: f64,
}

#[derive(Debug, Serialize)]
pub struct StorefrontProductsResponseDto {
    pub items: Vec<PublicProductCardDto>,
    pub categories: Vec<PublicCategoryDto>,
    pub fabric_types: Vec<PublicFabricTypeDto>,
    pub price_range: PublicPriceRangeDto,
    pub pagination: PublicPaginationDto,
}

// ---------------------------------------------------------------------------
// Product Detail (/api/storefront/products/{slug})
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize)]
pub struct PublicMediaItemDto {
    pub id: Uuid,
    pub media_type: String,
    pub url: String,
    pub thumbnail_url: Option<String>,
    pub display_order: i32,
}

#[derive(Debug, Serialize)]
pub struct PublicVariantDto {
    pub id: Uuid,
    pub color_name: Option<String>,
    pub color_hex: Option<String>,
    pub cut_length_label: Option<String>,
    pub sku: String,
    pub price: f64,
    pub price_display: String,
    pub stock_quantity: i32,
    pub dimensions_label: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PublicProductDetailDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub image_url: String,
    pub description: Option<String>,
    pub fabric_type: Option<String>,
    pub fabric_care_note: Option<String>,
    pub category_id: Option<Uuid>,
    pub category_title: Option<String>,
    pub category_slug: Option<String>,
    pub mrp: f64,
    pub sale_price: f64,
    pub mrp_display: String,
    pub sale_price_display: String,
    pub discount_percent: i32,
    pub dimensions_label: Option<String>,
    pub in_stock: bool,
    pub total_stock: i32,
    pub media: Vec<PublicMediaItemDto>,
    pub variants: Vec<PublicVariantDto>,
    pub avg_rating: Option<f64>,
    pub review_count: usize,
    pub reviews: Vec<PublicReviewDto>,
    pub related_products: Vec<PublicProductCardDto>,
    pub seo: Option<PublicSeoDto>,
}

// ---------------------------------------------------------------------------
// Support & Legal Policies (/api/storefront/policies)
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize)]
pub struct PublicPoliciesResponseDto {
    pub config: PublicStoreConfigDto,
    pub privacy_policy: Option<String>,
    pub terms_condition: Option<String>,
    pub return_refund_policy: Option<String>,
    pub updated_at: Option<String>,
    pub seo: Option<PublicSeoDto>,
}

// ---------------------------------------------------------------------------
// Customer Cart, Wishlist, Addresses, Checkout, Orders, Reviews, Enquiries
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize)]
pub struct CartItemDto {
    pub id: Uuid,
    pub product_id: Uuid,
    pub product_slug: String,
    pub product_name: String,
    pub product_image: String,
    pub fabric_type: Option<String>,
    pub variant_id: Option<Uuid>,
    pub color_name: Option<String>,
    pub color_hex: Option<String>,
    pub cut_length_label: Option<String>,
    pub sku: Option<String>,
    pub quantity: i32,
    pub max_stock: i32,
    pub unit_price: f64,
    pub unit_price_display: String,
    pub line_total: f64,
    pub line_total_display: String,
}

#[derive(Debug, Serialize)]
pub struct CartResponseDto {
    pub items: Vec<CartItemDto>,
    pub item_count: i32,
    pub subtotal: f64,
    pub subtotal_display: String,
    pub shipping_fee: f64,
    pub shipping_fee_display: String,
    pub free_shipping_threshold: f64,
    pub total_amount: f64,
    pub total_amount_display: String,
}

#[derive(Debug, Deserialize)]
pub struct AddCartItemDto {
    pub product_id: Uuid,
    pub variant_id: Option<Uuid>,
    pub quantity: Option<i32>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateCartItemDto {
    pub quantity: i32,
}

#[derive(Debug, Serialize)]
pub struct WishlistResponseDto {
    pub items: Vec<PublicProductCardDto>,
}

#[derive(Debug, Deserialize)]
pub struct WishlistToggleDto {
    pub product_id: Uuid,
}

#[derive(Debug, Serialize)]
pub struct CustomerAddressDto {
    pub id: Uuid,
    pub address_line_1: String,
    pub address_line_2: Option<String>,
    pub city: String,
    pub state: String,
    pub pincode: String,
    pub is_default: bool,
}

#[derive(Debug, Deserialize)]
pub struct UpsertCustomerAddressDto {
    pub id: Option<Uuid>,
    pub address_line_1: String,
    pub address_line_2: Option<String>,
    pub city: String,
    pub state: String,
    pub pincode: String,
    pub is_default: Option<bool>,
}

#[derive(Debug, Serialize)]
pub struct PublicOrderItemDto {
    pub id: Uuid,
    pub product_id: Uuid,
    pub product_name: String,
    pub product_image: Option<String>,
    pub variant_label: Option<String>,
    pub color_hex: Option<String>,
    pub sku: Option<String>,
    pub quantity: i32,
    pub unit_price: f64,
    pub unit_price_display: String,
    pub total_price: f64,
    pub total_price_display: String,
}

#[derive(Debug, Serialize)]
pub struct PublicPaymentSummaryDto {
    pub gateway: String,
    pub payment_method: String,
    pub status: String,
    pub payment_reference: Option<String>,
    pub payment_proof_url: Option<String>,
    pub paid_at: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PublicOrderDto {
    pub id: Uuid,
    pub order_number: String,
    pub order_status: String,
    pub payment_status: String,
    pub subtotal: f64,
    pub subtotal_display: String,
    pub shipping_fee: f64,
    pub shipping_fee_display: String,
    pub discount_amount: f64,
    pub total_amount: f64,
    pub total_amount_display: String,
    pub shipping_address: serde_json::Value,
    pub courier_name: Option<String>,
    pub tracking_number: Option<String>,
    pub tracking_url: Option<String>,
    pub customer_notes: Option<String>,
    pub shipped_at: Option<String>,
    pub delivered_at: Option<String>,
    pub created_at: String,
    pub items: Vec<PublicOrderItemDto>,
    pub payment: Option<PublicPaymentSummaryDto>,
}

#[derive(Debug, Serialize)]
pub struct CheckoutResponseDto {
    pub success: bool,
    pub idempotent_replay: bool,
    pub message: String,
    pub order: PublicOrderDto,
}

#[derive(Debug, Deserialize)]
pub struct CreateCustomerReviewDto {
    pub product_id: Uuid,
    pub rating: i32,
    pub comment: String,
}

#[derive(Debug, Serialize)]
pub struct CustomerEnquiryDto {
    pub id: Uuid,
    pub enquiry_type: String,
    pub subject: String,
    pub message: String,
    pub status: String,
    pub admin_reply: Option<String>,
    pub replied_at: Option<String>,
    pub created_at: String,
}
