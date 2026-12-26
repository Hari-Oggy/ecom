export interface SocialLinkItem {
  platform: string;
  url: string;
  handle?: string | null;
}

export interface LoginMediaItem {
  id: string;
  media_type: 'image' | 'video';
  url: string;
  thumbnail_url?: string | null;
  label?: string | null;
  display_order: number;
}

export interface SiteSettings {
  id: number;
  site_name: string;
  store_tagline: string | null;
  logo_url: string | null;
  favicon_url: string | null;
  support_email: string | null;
  support_phone: string | null;
  privacy_policy: string | null;
  terms_condition: string | null;
  return_refund_policy: string | null;
  under_maintenance: boolean;
  maintenance_message: string | null;
  social_links: SocialLinkItem[];
  admin_login_headline: string | null;
  admin_login_subtext: string | null;
  admin_login_media: LoginMediaItem[];
  updated_by_id: number | null;
  updated_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface SiteSettingsResponse {
  success: boolean;
  message: string;
  settings: SiteSettings;
}

export interface PublicLoginMediaResponse {
  site_name: string;
  logo_url: string | null;
  admin_login_headline: string | null;
  admin_login_subtext: string | null;
  media: LoginMediaItem[];
}
