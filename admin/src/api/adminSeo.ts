import type { ApiErrorPayload } from '../types/catalog';
import type { SeoListResponse, SeoMutationResponse, SeoSimpleResponse } from '../types/seo';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: ApiErrorPayload;
}

async function fetchApi<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  const isFormData = init?.body instanceof FormData;
  const res = await fetch(url, {
    credentials: 'include',
    headers: isFormData
      ? init?.headers
      : { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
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

export const adminSeoApi = {
  listRoutes(params: {
    search?: string;
    entity_type?: string;
    health?: string;
    robots?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.entity_type && params.entity_type !== 'ALL') {
      qs.set('entity_type', params.entity_type);
    }
    if (params.health && params.health !== 'ALL') qs.set('health', params.health);
    if (params.robots && params.robots !== 'ALL') qs.set('robots', params.robots);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return fetchApi<SeoListResponse>(`/api/admin/seo?${qs.toString()}`);
  },

  upsertRoute(formData: FormData) {
    return fetchApi<SeoMutationResponse>('/api/admin/seo', {
      method: 'POST',
      body: formData,
    });
  },

  deleteRoute(id: string) {
    return fetchApi<SeoSimpleResponse>(`/api/admin/seo/${id}`, {
      method: 'DELETE',
    });
  },
};
