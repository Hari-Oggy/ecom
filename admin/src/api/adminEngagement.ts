import type { ApiErrorPayload } from '../types/catalog';
import type {
  BulkActionResponse,
  EngagementSimpleResponse,
  EnquiriesListResponse,
  ReviewsListResponse,
} from '../types/engagement';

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

export const adminEngagementApi = {
  listReviews(params: {
    search?: string;
    status?: string;
    rating?: string;
    verified?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params.rating && params.rating !== 'ALL') qs.set('rating', params.rating);
    if (params.verified && params.verified !== 'ALL') qs.set('verified', params.verified);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return fetchJson<ReviewsListResponse>(`/api/admin/reviews?${qs.toString()}`);
  },

  upsertReview(payload: {
    id: string;
    is_approved: boolean;
    comment?: string | null;
    rating?: number;
    is_verified_purchase?: boolean;
  }) {
    return fetchJson<EngagementSimpleResponse>('/api/admin/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  bulkModerateReviews(ids: string[], action: 'APPROVE' | 'HIDE' | 'DELETE') {
    return fetchJson<BulkActionResponse>('/api/admin/reviews/bulk-moderate', {
      method: 'POST',
      body: JSON.stringify({ ids, action }),
    });
  },

  deleteReview(id: string) {
    return fetchJson<EngagementSimpleResponse>(`/api/admin/reviews/${id}`, {
      method: 'DELETE',
    });
  },

  listEnquiries(params: {
    search?: string;
    status?: string;
    enquiry_type?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params.enquiry_type && params.enquiry_type !== 'ALL') {
      qs.set('enquiry_type', params.enquiry_type);
    }
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return fetchJson<EnquiriesListResponse>(`/api/admin/enquiries?${qs.toString()}`);
  },

  upsertEnquiry(payload: { id: string; status: string; admin_reply?: string | null }) {
    return fetchJson<EngagementSimpleResponse>('/api/admin/enquiries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteEnquiry(id: string) {
    return fetchJson<EngagementSimpleResponse>(`/api/admin/enquiries/${id}`, {
      method: 'DELETE',
    });
  },
};
