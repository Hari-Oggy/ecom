import type {
  BannerMutationResponse,
  BannerSimpleResponse,
  BannersListResponse,
} from '../types/banners';
import type { ApiErrorPayload } from '../types/catalog';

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

export const adminBannersApi = {
  listBanners(params: {
    search?: string;
    display_type?: string;
    status?: string;
    media_type?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.display_type && params.display_type !== 'ALL') {
      qs.set('display_type', params.display_type);
    }
    if (params.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params.media_type && params.media_type !== 'ALL') {
      qs.set('media_type', params.media_type);
    }
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return fetchApi<BannersListResponse>(`/api/admin/banners?${qs.toString()}`);
  },

  upsertBanner(formData: FormData) {
    return fetchApi<BannerMutationResponse>('/api/admin/banners', {
      method: 'POST',
      body: formData,
    });
  },

  toggleActive(id: string, isActive: boolean) {
    return fetchApi<BannerMutationResponse>(`/api/admin/banners/${id}/toggle`, {
      method: 'POST',
      body: JSON.stringify({ is_active: isActive }),
    });
  },

  reorderBanners(orderedIds: string[]) {
    return fetchApi<BannerSimpleResponse>('/api/admin/banners/reorder', {
      method: 'POST',
      body: JSON.stringify({ ordered_ids: orderedIds }),
    });
  },

  duplicateBanner(id: string) {
    return fetchApi<BannerMutationResponse>(`/api/admin/banners/${id}/duplicate`, {
      method: 'POST',
    });
  },

  deleteBanner(id: string) {
    return fetchApi<BannerSimpleResponse>(`/api/admin/banners/${id}`, {
      method: 'DELETE',
    });
  },
};
