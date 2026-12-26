export interface Pagination {
  page: number;
  limit: number;
  total_items: number;
  total_pages: number;
}

export interface CatalogKpiCard {
  key: string;
  title: string;
  value: string;
  subtitle: string;
  tone: 'positive' | 'warning' | 'error' | 'neutral';
}

export interface ApiErrorPayload {
  success: false;
  code: string;
  message: string;
  field?: string;
  can_archive?: boolean;
}

export interface ProductMedia {
  id: string;
  product_id: string;
  media_type: 'image' | 'video' | string;
  url: string;
  thumbnail_url: string | null;
  display_order: number;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  color_name: string | null;
  color_hex: string | null;
  length_value: number | null;
  length_unit: string | null;
  width_value: number | null;
  width_unit: string | null;
  cut_length_label: string | null;
  sku: string;
  price_override: number | null;
  effective_price: number;
  effective_price_display: string;
  stock_quantity: number;
  stock_status: 'IN_STOCK' | 'LOW' | 'OUT';
  updated_at: string;
}

export interface ProductItem {
  id: string;
  category_id: string | null;
  category_title: string | null;
  pd_name: string;
  slug: string;
  pd_image: string;
  fabric_type: string | null;
  product_detail: string | null;
  mrp: number;
  mrp_display: string;
  sale_price: number;
  sale_price_display: string;
  discount_percentage: number;
  default_length_value: number | null;
  default_length_unit: string | null;
  default_width_value: number | null;
  default_width_unit: string | null;
  default_dimension_label: string | null;
  is_active: boolean;
  archived_at: string | null;
  variant_count: number;
  total_stock: number;
  low_stock_variant_count: number;
  media_count: number;
  stock_status: 'IN_STOCK' | 'LOW' | 'OUT' | 'NO_VARIANTS' | 'ARCHIVED';
  media: ProductMedia[];
  variants: ProductVariant[];
  created_at: string;
  updated_at: string;
}

export interface ProductsListResponse {
  success: boolean;
  kpi_cards: CatalogKpiCard[];
  items: ProductItem[];
  pagination: Pagination;
}

export interface CategoryItem {
  id: string;
  title: string | null;
  subtitle: string | null;
  slug: string;
  is_active: boolean;
  image_video: string | null;
  display_type: 'permanent' | 'scheduled' | string;
  product_count: number;
  created_at: string;
  updated_at: string;
}

export interface CategoriesListResponse {
  success: boolean;
  items: CategoryItem[];
  pagination: Pagination;
}

export interface FabricTypeItem {
  id: string;
  name: string;
  sku_prefix: string;
  default_width_value: number | null;
  default_width_unit: string | null;
  default_width_label: string | null;
  gsm_care_note: string | null;
  is_active: boolean;
  product_count: number;
  created_at: string;
  updated_at: string;
}

export interface FabricTypesListResponse {
  success: boolean;
  items: FabricTypeItem[];
  pagination: Pagination;
}

export interface UpsertVariantPayload {
  id?: string;
  product_id: string;
  color_name?: string | null;
  color_hex?: string | null;
  length_value?: number | null;
  length_unit?: string | null;
  width_value?: number | null;
  width_unit?: string | null;
  cut_length_label?: string | null;
  sku: string;
  price_override?: number | null;
  stock_quantity: number;
}

export interface UpsertFabricTypePayload {
  id?: string;
  name: string;
  sku_prefix: string;
  default_width_value?: number | null;
  default_width_unit?: string | null;
  gsm_care_note?: string | null;
  is_active?: boolean;
}

export type CatalogTab = 'products' | 'categories' | 'fabrics';
