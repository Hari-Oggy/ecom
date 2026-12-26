export interface PublicSocialLink {
  platform: string;
  url: string;
  handle?: string | null;
}

export interface PublicStoreConfig {
  site_name: string;
  store_tagline: string | null;
  logo_url: string | null;
  favicon_url: string | null;
  support_email: string | null;
  support_phone: string | null;
  under_maintenance: boolean;
  maintenance_message: string | null;
  social_links: PublicSocialLink[];
}

export interface PublicBanner {
  id: string;
  title: string | null;
  subtitle: string | null;
  image_video: string;
  media_type: "image" | "video" | string;
  thumbnail_url: string | null;
  mobile_image_video: string | null;
  mobile_media_type: string | null;
  mobile_thumbnail_url: string | null;
  redirect_url: string | null;
  cta_label: string | null;
  display_order: number;
}

export interface PublicCategory {
  id: string;
  title: string;
  subtitle: string | null;
  slug: string;
  image_video: string | null;
  product_count: number;
}

export interface PublicFabricType {
  id: string;
  name: string;
  sku_prefix: string;
  gsm_care_note: string | null;
  product_count: number;
}

export interface PublicSwatch {
  color_name: string | null;
  color_hex: string;
}

export interface PublicProductCard {
  id: string;
  name: string;
  slug: string;
  image_url: string;
  fabric_type: string | null;
  category_title: string | null;
  category_slug: string | null;
  mrp: number;
  sale_price: number;
  mrp_display: string;
  sale_price_display: string;
  discount_percent: number;
  dimensions_label: string | null;
  variant_count: number;
  in_stock: boolean;
  total_stock: number;
  swatches: PublicSwatch[];
  avg_rating: number | null;
  review_count: number;
}

export interface PublicReview {
  id: string;
  product_name: string;
  product_slug: string;
  customer_name: string;
  rating: number;
  comment: string;
  is_verified_purchase: boolean;
  created_at: string;
}

export interface PublicSeo {
  meta_title: string | null;
  meta_description: string | null;
  og_image_url: string | null;
}

export interface StorefrontHomeData {
  config: PublicStoreConfig;
  banners: PublicBanner[];
  categories: PublicCategory[];
  fabric_types: PublicFabricType[];
  featured_products: PublicProductCard[];
  reviews: PublicReview[];
  seo: PublicSeo | null;
}

export interface PublicPagination {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface PublicPriceRange {
  min: number;
  max: number;
}

export interface StorefrontProductsResponse {
  items: PublicProductCard[];
  categories: PublicCategory[];
  fabric_types: PublicFabricType[];
  price_range: PublicPriceRange;
  pagination: PublicPagination;
}

export interface PublicMediaItem {
  id: string;
  media_type: "image" | "video" | string;
  url: string;
  thumbnail_url: string | null;
  display_order: number;
}

export interface PublicVariant {
  id: string;
  color_name: string | null;
  color_hex: string | null;
  cut_length_label: string | null;
  sku: string;
  price: number;
  price_display: string;
  stock_quantity: number;
  dimensions_label: string | null;
}

export interface PublicProductDetail {
  id: string;
  name: string;
  slug: string;
  image_url: string;
  description: string | null;
  fabric_type: string | null;
  fabric_care_note: string | null;
  category_id: string | null;
  category_title: string | null;
  category_slug: string | null;
  mrp: number;
  sale_price: number;
  mrp_display: string;
  sale_price_display: string;
  discount_percent: number;
  dimensions_label: string | null;
  in_stock: boolean;
  total_stock: number;
  media: PublicMediaItem[];
  variants: PublicVariant[];
  avg_rating: number | null;
  review_count: number;
  reviews: PublicReview[];
  related_products: PublicProductCard[];
  seo: PublicSeo | null;
}

export interface PublicPoliciesResponse {
  config: PublicStoreConfig;
  privacy_policy: string | null;
  terms_condition: string | null;
  return_refund_policy: string | null;
  updated_at: string | null;
  seo: PublicSeo | null;
}

export interface CartItem {
  id: string;
  product_id: string;
  product_slug: string;
  product_name: string;
  product_image: string;
  fabric_type: string | null;
  variant_id: string | null;
  color_name: string | null;
  color_hex: string | null;
  cut_length_label: string | null;
  sku: string | null;
  quantity: number;
  max_stock: number;
  unit_price: number;
  unit_price_display: string;
  line_total: number;
  line_total_display: string;
}

export interface CartResponse {
  items: CartItem[];
  item_count: number;
  subtotal: number;
  subtotal_display: string;
  shipping_fee: number;
  shipping_fee_display: string;
  free_shipping_threshold: number;
  total_amount: number;
  total_amount_display: string;
}

export interface WishlistResponse {
  items: PublicProductCard[];
}

export interface CustomerAddress {
  id: string;
  address_line_1: string;
  address_line_2: string | null;
  city: string;
  state: string;
  pincode: string;
  is_default: boolean;
}

export interface PublicOrderItem {
  id: string;
  product_id: string;
  product_name: string;
  product_image: string | null;
  variant_label: string | null;
  color_hex: string | null;
  sku: string | null;
  quantity: number;
  unit_price: number;
  unit_price_display: string;
  total_price: number;
  total_price_display: string;
}

export interface PublicPaymentSummary {
  gateway: string;
  payment_method: string;
  status: string;
  payment_reference: string | null;
  payment_proof_url: string | null;
  paid_at: string | null;
}

export interface PublicOrder {
  id: string;
  order_number: string;
  order_status: string;
  payment_status: string;
  subtotal: number;
  subtotal_display: string;
  shipping_fee: number;
  shipping_fee_display: string;
  discount_amount: number;
  total_amount: number;
  total_amount_display: string;
  shipping_address: {
    recipient_name?: string;
    phone?: string;
    address_line_1?: string;
    address_line_2?: string | null;
    city?: string;
    state?: string;
    pincode?: string;
  };
  courier_name: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  customer_notes: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  created_at: string;
  items: PublicOrderItem[];
  payment: PublicPaymentSummary | null;
}

export interface CheckoutResponse {
  success: boolean;
  idempotent_replay: boolean;
  message: string;
  order: PublicOrder;
}

export interface CustomerEnquiry {
  id: string;
  enquiry_type: string;
  subject: string;
  message: string;
  status: string;
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
}
