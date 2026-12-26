import type { Pagination } from './catalog';

export interface EngagementKpiCard {
  key: string;
  title: string;
  value: string;
  subtitle: string;
  tone: string;
}

export interface AdminReviewItem {
  id: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  user_id: string;
  customer_name: string;
  customer_email: string;
  order_id: string | null;
  rating: number;
  comment: string | null;
  is_verified_purchase: boolean;
  is_approved: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReviewsListResponse {
  kpi_cards: EngagementKpiCard[];
  items: AdminReviewItem[];
  pagination: Pagination;
  total_reviews_all: number;
  total_enquiries_all: number;
}

export interface AdminEnquiryItem {
  id: string;
  user_id: string | null;
  product_id: string | null;
  product_name: string | null;
  enquiry_type: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: string;
  admin_reply: string | null;
  replied_by_id: number | null;
  replied_by_name: string | null;
  replied_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnquiriesListResponse {
  kpi_cards: EngagementKpiCard[];
  items: AdminEnquiryItem[];
  pagination: Pagination;
  total_reviews_all: number;
  total_enquiries_all: number;
}

export interface EngagementSimpleResponse {
  success: boolean;
  message: string;
}

export interface BulkActionResponse {
  success: boolean;
  message: string;
  affected_count: number;
}
