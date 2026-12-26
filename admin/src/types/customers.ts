import type { Pagination } from './catalog';

export interface CustomerKpiCard {
  key: string;
  title: string;
  value: string;
  subtitle: string;
  tone: string;
}

export interface CustomerAddress {
  id: string;
  user_id: string;
  address_line_1: string;
  address_line_2: string | null;
  city: string;
  state: string;
  pincode: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface CustomerListItem {
  id: string;
  username: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  gender: string | null;
  role: string;
  auth_provider: string;
  is_active: boolean;
  deactivated_at: string | null;
  default_address: CustomerAddress | null;
  address_count: number;
  order_count: number;
  total_spend: number;
  total_spend_display: string;
  created_at: string;
}

export interface CustomersListResponse {
  kpi_cards: CustomerKpiCard[];
  items: CustomerListItem[];
  pagination: Pagination;
}

export interface CustomerOrderSummary {
  id: string;
  order_number: string;
  order_status: string;
  payment_status: string;
  total_amount: number;
  total_display: string;
  courier_name: string | null;
  tracking_number: string | null;
  created_at: string;
}

export interface CustomerDetail {
  id: string;
  username: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  gender: string | null;
  role: string;
  auth_provider: string;
  is_active: boolean;
  deactivated_at: string | null;
  order_count: number;
  total_spend: number;
  total_spend_display: string;
  created_at: string;
  updated_at: string;
  addresses: CustomerAddress[];
  recent_orders: CustomerOrderSummary[];
}

export interface CustomerMutationResponse {
  success: boolean;
  message: string;
  customer: CustomerDetail;
}

export interface AddressMutationResponse {
  success: boolean;
  message: string;
  address: CustomerAddress;
}

export interface CustomerSimpleResponse {
  success: boolean;
  message: string;
}
