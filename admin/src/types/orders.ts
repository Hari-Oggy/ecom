import type { Pagination } from './catalog';

export type OrderModalTab = 'summary' | 'payment' | 'delivery' | 'items' | 'shipping' | 'invoice';

export interface OrderKpiCard {
  key: string;
  title: string;
  primary_value: string;
  secondary_value: string;
  filter_key: 'ALL' | 'UPI' | 'MANUAL' | 'TRANSIT' | 'ALERTS' | string;
  tone: 'primary' | 'positive' | 'warning' | 'secondary' | 'error' | 'neutral';
}

export interface OrderSummaryItem {
  id: string;
  order_number: string;
  user_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  shipping_city: string | null;
  shipping_state: string | null;
  shipping_pincode: string | null;
  order_status: string;
  payment_status: string;
  item_count: number;
  first_item_name: string | null;
  subtotal: number;
  shipping_fee: number;
  discount_amount: number;
  total_amount: number;
  total_display: string;
  gateway: string | null;
  payment_method: string | null;
  latest_payment_status: string | null;
  payment_reference: string | null;
  courier_name: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderLineItem {
  id: string;
  product_id: string;
  product_name_snapshot: string;
  product_image_snapshot: string | null;
  quantity: number;
  unit_price: number;
  unit_price_display: string;
  total_price: number;
  total_price_display: string;
}

export interface OrderPayment {
  id: string;
  gateway: string;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  payment_method: string;
  payment_reference: string | null;
  payment_proof_url: string | null;
  amount: number;
  amount_display: string;
  currency: string;
  status: string;
  failure_reason: string | null;
  raw_webhook_payload: Record<string, unknown> | null;
  verified_by: number | null;
  verified_by_name: string | null;
  verified_at: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface OrderTimelineStep {
  key: string;
  label: string;
  completed: boolean;
  timestamp: string | null;
  detail: string;
}

export interface OrderDetail {
  id: string;
  order_number: string;
  user_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  order_status: string;
  payment_status: string;
  subtotal: number;
  subtotal_display: string;
  shipping_fee: number;
  shipping_fee_display: string;
  discount_amount: number;
  discount_amount_display: string;
  total_amount: number;
  total_display: string;
  shipping_address: Record<string, unknown>;
  courier_name: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  customer_notes: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
  items: OrderLineItem[];
  payments: OrderPayment[];
  timeline: OrderTimelineStep[];
}

export interface OrdersListResponse {
  success: boolean;
  kpi_cards: OrderKpiCard[];
  items: OrderSummaryItem[];
  pagination: Pagination;
}

export interface OrderMutationResponse {
  success: boolean;
  action: 'created' | 'updated' | 'existing';
  deduplicated: boolean;
  message: string;
  data: OrderDetail;
}

export interface LookupCustomer {
  id: string;
  username: string;
  email: string;
  phone: string | null;
}

export interface LookupProduct {
  id: string;
  pd_name: string;
  sale_price: number;
  sale_price_display: string;
  pd_image: string;
}
