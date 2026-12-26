import type { Pagination } from './catalog';

export interface BannerKpiCard {
  key: string;
  title: string;
  value: string;
  subtitle: string;
  tone: string;
}

export type BannerMediaType = 'image' | 'video';
export type BannerDisplayType = 'permanent' | 'scheduled';
export type BannerLiveStatus = 'LIVE' | 'SCHEDULED' | 'EXPIRED' | 'INACTIVE';

export interface BannerItem {
  id: string;
  title: string | null;
  subtitle: string | null;
  image_video: string;
  media_type: BannerMediaType;
  thumbnail_url: string | null;
  mobile_image_video: string | null;
  mobile_media_type: BannerMediaType | null;
  mobile_thumbnail_url: string | null;
  redirect_url: string | null;
  cta_label: string | null;
  display_type: BannerDisplayType;
  start_date: string | null;
  end_date: string | null;
  display_order: number;
  is_active: boolean;
  live_status: BannerLiveStatus;
  created_at: string;
  updated_at: string;
}

export interface BannersListResponse {
  kpi_cards: BannerKpiCard[];
  items: BannerItem[];
  pagination: Pagination;
}

export interface BannerMutationResponse {
  success: boolean;
  message: string;
  banner: BannerItem;
}

export interface BannerSimpleResponse {
  success: boolean;
  message: string;
}
