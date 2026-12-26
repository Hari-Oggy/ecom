import type { ApiErrorPayload } from '../types/catalog';
import type {
  LookupCustomer,
  LookupProduct,
  OrderMutationResponse,
  OrdersListResponse,
} from '../types/orders';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: ApiErrorPayload;
}

async function fetchApi<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  const isFormData = init?.body instanceof FormData;
  const response = await fetch(url, {
    credentials: 'include',
    headers: isFormData
      ? init?.headers
      : {
          'Content-Type': 'application/json',
          ...(init?.headers ?? {}),
        },
    ...init,
  });

  const payload = await response.json().catch(() => null);
  if (response.ok) {
    return { ok: true, status: response.status, data: payload as T };
  }
  return {
    ok: false,
    status: response.status,
    error: (payload as ApiErrorPayload) ?? {
      success: false,
      code: 'HTTP_ERROR',
      message: `Request failed with status ${response.status}.`,
    },
  };
}

export const adminOrdersApi = {
  listOrders(params: {
    search?: string;
    status?: string;
    payment_filter?: string;
    carrier?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params.payment_filter && params.payment_filter !== 'ALL') {
      qs.set('payment_filter', params.payment_filter);
    }
    if (params.carrier && params.carrier !== 'ALL') qs.set('carrier', params.carrier);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return fetchApi<OrdersListResponse>(`/api/admin/orders?${qs.toString()}`);
  },

  exportCsvUrl(params: {
    search?: string;
    status?: string;
    payment_filter?: string;
    carrier?: string;
  }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params.payment_filter && params.payment_filter !== 'ALL') {
      qs.set('payment_filter', params.payment_filter);
    }
    if (params.carrier && params.carrier !== 'ALL') qs.set('carrier', params.carrier);
    const str = qs.toString();
    return str ? `/api/admin/orders/export?${str}` : '/api/admin/orders/export';
  },

  getOrderDetail(id: string) {
    return fetchApi<OrderMutationResponse>(`/api/admin/orders/${id}`);
  },

  getLookupOptions() {
    return fetchApi<{
      success: boolean;
      customers: LookupCustomer[];
      products: LookupProduct[];
    }>('/api/admin/orders/lookup-options');
  },

  upsertOrder(formData: FormData, idempotencyKey?: string) {
    return fetchApi<OrderMutationResponse>('/api/admin/orders', {
      method: 'POST',
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
      body: formData,
    });
  },

  verifyPayment(orderId: string, formData: FormData) {
    return fetchApi<OrderMutationResponse>(`/api/admin/orders/${orderId}/verify-payment`, {
      method: 'POST',
      body: formData,
    });
  },

  dispatchOrder(
    orderId: string,
    payload: {
      order_status?: string;
      courier_name?: string;
      tracking_number?: string;
      tracking_url?: string;
      notify_customer?: boolean;
      expected_updated_at?: string;
    },
  ) {
    return fetchApi<OrderMutationResponse>(`/api/admin/orders/${orderId}/dispatch`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  bulkUpdateStatus(ids: string[], orderStatus: string, courierName?: string) {
    return fetchApi<{
      success: boolean;
      updated_count: number;
      skipped: { id: string; order_number: string; reason: string }[];
      message: string;
    }>('/api/admin/orders/bulk-status', {
      method: 'POST',
      body: JSON.stringify({ ids, order_status: orderStatus, courier_name: courierName || null }),
    });
  },
};
