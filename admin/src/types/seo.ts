import type { Pagination } from './catalog';

export interface SeoKpiCard {
  key: string;
  title: string;
  value: string;
  subtitle: string;
  tone: string;
}

export interface AdminSeoItem {
  id: string;
  page_path: string;
  entity_type: string;
  entity_id: string | null;
  meta_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  robots: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image_url: string | null;
  og_type: string | null;
  twitter_card: string | null;
  structured_data: Record<string, unknown> | null;
  health: 'GOOD' | 'WARNING' | 'MISSING';
  health_issues: string[];
  created_at: string;
  updated_at: string;
}

export interface SeoListResponse {
  kpi_cards: SeoKpiCard[];
  items: AdminSeoItem[];
  pagination: Pagination;
}

export interface SeoMutationResponse {
  success: boolean;
  message: string;
  item: AdminSeoItem;
}

export interface SeoSimpleResponse {
  success: boolean;
  message: string;
}
