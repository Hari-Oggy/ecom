import type { ApiErrorPayload } from '../types/catalog';
import type {
  AddressMutationResponse,
  CustomerDetail,
  CustomerMutationResponse,
  CustomerSimpleResponse,
  CustomersListResponse,
} from '../types/customers';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: ApiErrorPayload;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const payload = await res.json().catch(() => null);
  if (res.ok) return { ok: true, status: res.status, data: payload as T };
  return {
    ok: false,
    status: res.status,
    error: (payload as ApiErrorPayload) ?? {
      success: false,
      code: 'HTTP_ERROR',
      message: `Request failed with status ${res.status}.`,
    },
  };
}

export const adminCustomersApi = {
  listCustomers(params: {
    search?: string;
    auth_provider?: string;
    gender?: string;
    status?: string;
    orders_filter?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.auth_provider && params.auth_provider !== 'ALL') {
      qs.set('auth_provider', params.auth_provider);
    }
    if (params.gender && params.gender !== 'ALL') qs.set('gender', params.gender);
    if (params.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params.orders_filter && params.orders_filter !== 'ALL') {
      qs.set('orders_filter', params.orders_filter);
    }
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return fetchJson<CustomersListResponse>(`/api/admin/customers?${qs.toString()}`);
  },

  getCustomerDetail(id: string) {
    return fetchJson<CustomerDetail>(`/api/admin/customers/${id}`);
  },

  upsertCustomer(payload: {
    id?: string;
    username: string;
    email: string;
    phone?: string | null;
    gender?: string | null;
    password?: string | null;
    is_active?: boolean;
  }) {
    return fetchJson<CustomerMutationResponse>('/api/admin/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  setCustomerStatus(id: string, isActive: boolean) {
    return fetchJson<CustomerMutationResponse>(`/api/admin/customers/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ is_active: isActive }),
    });
  },

  deleteCustomer(id: string) {
    return fetchJson<CustomerSimpleResponse>(`/api/admin/customers/${id}`, {
      method: 'DELETE',
    });
  },

  upsertAddress(payload: {
    id?: string;
    user_id: string;
    address_line_1: string;
    address_line_2?: string | null;
    city: string;
    state: string;
    pincode: string;
    is_default?: boolean;
  }) {
    return fetchJson<AddressMutationResponse>('/api/admin/customers/addresses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteAddress(id: string) {
    return fetchJson<CustomerSimpleResponse>(`/api/admin/customers/addresses/${id}`, {
      method: 'DELETE',
    });
  },
};
