export type KpiTone = 'positive' | 'warning' | 'error' | 'neutral';

export interface DashboardCard {
  key: string;
  title: string;
  value: string | number;
  amount?: number;
  currency?: string;
  count?: number;
  subtitle: string;
  tone: KpiTone;
  metrics: Record<string, unknown>;
}

export interface DashboardOrder {
  id: string;
  order_number: string;
  created_at: string;
  customer_name: string;
  customer_email: string;
  shipping_city: string | null;
  shipping_state: string | null;
  item_count: number;
  gateway: string | null;
  payment_method: string | null;
  payment_status: string;
  order_status: string;
  total_amount: number;
  total_display: string;
}

export interface StockVariantItem {
  id: string;
  product_id: string;
  product_name: string;
  product_image: string;
  sku: string;
  color_name: string | null;
  color_hex: string | null;
  cut_length_label: string | null;
  stock_quantity: number;
  severity: 'OUT_OF_STOCK' | 'CRITICAL' | 'LOW';
}

export interface StockDetails {
  low_stock_threshold: number;
  total_products: number;
  total_variants: number;
  in_stock_count: number;
  low_stock_count: number;
  out_of_stock_count: number;
  low_stock_variants: StockVariantItem[];
}

export interface GatewayBreakdown {
  gateway: string;
  label: string;
  count: number;
  captured_amount: number;
  captured_amount_display: string;
  share_percentage: number;
}

export interface DashboardPayment {
  id: string;
  order_id: string;
  order_number: string;
  customer_name: string;
  gateway: string;
  payment_method: string;
  amount: number;
  amount_display: string;
  currency: string;
  status: string;
  failure_reason: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface PaymentsSummary {
  total_payments_30d: number;
  captured_count_30d: number;
  failed_count_30d: number;
  pending_count_30d: number;
  capture_rate_percentage: number;
  captured_amount_30d: number;
  captured_amount_display: string;
  gateways: GatewayBreakdown[];
  recent_payments: DashboardPayment[];
}

export interface DashboardReview {
  id: string;
  product_id: string;
  product_name: string;
  customer_name: string;
  rating: number;
  comment: string | null;
  is_verified_purchase: boolean;
  is_approved: boolean;
  created_at: string;
}

export interface ReviewsSection {
  pending_count: number;
  approved_count: number;
  total_count: number;
  items: DashboardReview[];
}

export interface DashboardEnquiry {
  id: string;
  product_id: string | null;
  enquiry_type: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

export interface EnquiriesSection {
  open_count: number;
  replied_count: number;
  closed_count: number;
  total_count: number;
  items: DashboardEnquiry[];
}

export interface DashboardData {
  dashboard_cards: DashboardCard[];
  recent_orders: DashboardOrder[];
  stock_details: StockDetails;
  payments_summary: PaymentsSummary;
  reviews: ReviewsSection;
  enquiries: EnquiriesSection;
  unread_notifications_count: number;
  generated_at: string;
}

export interface NotificationItem {
  id: string;
  notification_type: string;
  category: 'orders' | 'payments' | 'enquiries' | 'general';
  title: string;
  message: string | null;
  reference_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface EssentialAlert {
  key: string;
  severity: 'error' | 'warning' | 'info';
  title: string;
  message: string;
  count: number;
  link: string;
}

export type NotificationFilter = 'all' | 'unread' | 'orders' | 'payments' | 'enquiries';

export interface NotificationsData {
  success: boolean;
  unread_count: number;
  essential_alerts_count: number;
  essential_alerts: EssentialAlert[];
  items: NotificationItem[];
}

export interface SimpleActionResponse {
  success: boolean;
  message: string;
}
