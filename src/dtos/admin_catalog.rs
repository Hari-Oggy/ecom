use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize)]
pub struct PaginationDto {
    pub page: u64,
    pub limit: u64,
    pub total_items: u64,
    pub total_pages: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct CatalogKpiCardDto {
    pub key: &'static str,
    pub title: &'static str,
    pub value: String,
    pub subtitle: String,
    pub tone: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProductMediaDto {
    pub id: Uuid,
    pub product_id: Uuid,
    pub media_type: String,
    pub url: String,
    pub thumbnail_url: Option<String>,
    pub display_order: i32,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProductVariantDto {
    pub id: Uuid,
    pub product_id: Uuid,
    pub color_name: Option<String>,
    pub color_hex: Option<String>,
    pub length_value: Option<f64>,
    pub length_unit: Option<String>,
    pub width_value: Option<f64>,
    pub width_unit: Option<String>,
    pub cut_length_label: Option<String>,
    pub sku: String,
    pub price_override: Option<f64>,
    pub effective_price: f64,
    pub effective_price_display: String,
    pub stock_quantity: i32,
    pub stock_status: &'static str,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProductListItemDto {
    pub id: Uuid,
    pub category_id: Option<Uuid>,
    pub category_title: Option<String>,
    pub pd_name: String,
    pub slug: String,
    pub pd_image: String,
    pub fabric_type: Option<String>,
    pub product_detail: Option<String>,
    pub mrp: f64,
    pub mrp_display: String,
    pub sale_price: f64,
    pub sale_price_display: String,
    pub discount_percentage: i32,
    pub default_length_value: Option<f64>,
    pub default_length_unit: Option<String>,
    pub default_width_value: Option<f64>,
    pub default_width_unit: Option<String>,
    pub default_dimension_label: Option<String>,
    pub is_active: bool,
    pub archived_at: Option<DateTime<Utc>>,
    pub variant_count: i64,
    pub total_stock: i64,
    pub low_stock_variant_count: i64,
    pub media_count: i64,
    pub stock_status: &'static str,
    pub media: Vec<ProductMediaDto>,
    pub variants: Vec<ProductVariantDto>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProductsListResponseDto {
    pub success: bool,
    pub kpi_cards: Vec<CatalogKpiCardDto>,
    pub items: Vec<ProductListItemDto>,
    pub pagination: PaginationDto,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProductMutationResponseDto {
    pub success: bool,
    pub action: &'static str, // "created" | "updated"
    pub message: String,
    pub data: ProductListItemDto,
}

#[derive(Debug, Clone, Serialize)]
pub struct CategoryDto {
    pub id: Uuid,
    pub title: Option<String>,
    pub subtitle: Option<String>,
    pub slug: String,
    pub is_active: bool,
    pub image_video: Option<String>,
    pub display_type: String,
    pub product_count: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CategoriesListResponseDto {
    pub success: bool,
    pub items: Vec<CategoryDto>,
    pub pagination: PaginationDto,
}

#[derive(Debug, Clone, Serialize)]
pub struct CategoryMutationResponseDto {
    pub success: bool,
    pub action: &'static str,
    pub message: String,
    pub data: CategoryDto,
}

#[derive(Debug, Clone, Serialize)]
pub struct FabricTypeDto {
    pub id: Uuid,
    pub name: String,
    pub sku_prefix: String,
    pub default_width_value: Option<f64>,
    pub default_width_unit: Option<String>,
    pub default_width_label: Option<String>,
    pub gsm_care_note: Option<String>,
    pub is_active: bool,
    pub product_count: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct FabricTypesListResponseDto {
    pub success: bool,
    pub items: Vec<FabricTypeDto>,
    pub pagination: PaginationDto,
}

#[derive(Debug, Clone, Serialize)]
pub struct FabricTypeMutationResponseDto {
    pub success: bool,
    pub action: &'static str,
    pub message: String,
    pub data: FabricTypeDto,
}

#[derive(Debug, Deserialize)]
pub struct ProductListQuery {
    pub search: Option<String>,
    pub category_id: Option<String>,
    pub fabric_type: Option<String>,
    pub stock: Option<String>, // "all" | "in_stock" | "low" | "out" | "archived"
    pub sort: Option<String>,  // "newest" | "price_asc" | "price_desc" | "stock_asc"
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Deserialize)]
pub struct SimpleListQuery {
    pub search: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Deserialize)]
pub struct UpsertVariantDto {
    pub id: Option<Uuid>,
    pub product_id: Uuid,
    pub color_name: Option<String>,
    pub color_hex: Option<String>,
    pub length_value: Option<f64>,
    pub length_unit: Option<String>,
    pub width_value: Option<f64>,
    pub width_unit: Option<String>,
    pub cut_length_label: Option<String>,
    pub sku: String,
    pub price_override: Option<f64>,
    pub stock_quantity: i32,
}

#[derive(Debug, Serialize)]
pub struct VariantMutationResponseDto {
    pub success: bool,
    pub action: &'static str,
    pub message: String,
    pub data: ProductVariantDto,
}

#[derive(Debug, Deserialize)]
pub struct BulkStockItemDto {
    pub id: Uuid,
    pub stock_quantity: i32,
}

#[derive(Debug, Deserialize)]
pub struct BulkStockUpdateDto {
    pub updates: Vec<BulkStockItemDto>,
}

#[derive(Debug, Deserialize)]
pub struct UpsertFabricTypeDto {
    pub id: Option<Uuid>,
    pub name: String,
    pub sku_prefix: String,
    pub default_width_value: Option<f64>,
    pub default_width_unit: Option<String>,
    pub gsm_care_note: Option<String>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct BulkDeleteDto {
    pub ids: Vec<Uuid>,
}

#[derive(Debug, Serialize)]
pub struct BlockedDeleteItemDto {
    pub id: Uuid,
    pub name: String,
    pub reason: String,
    pub can_archive: bool,
}

#[derive(Debug, Serialize)]
pub struct BulkDeleteResponseDto {
    pub success: bool,
    pub deleted_count: usize,
    pub blocked: Vec<BlockedDeleteItemDto>,
    pub message: String,
}

#[derive(Debug, Deserialize)]
pub struct ArchiveToggleDto {
    pub is_active: bool,
}
