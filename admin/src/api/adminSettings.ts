import type { ApiErrorPayload } from '../types/catalog';
import type { PublicLoginMediaResponse, SiteSettingsResponse } from '../types/settings';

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

export const adminSettingsApi = {
  getSettings() {
    return fetchApi<SiteSettingsResponse>('/api/admin/settings');
  },

  saveSettings(formData: FormData) {
    return fetchApi<SiteSettingsResponse>('/api/admin/settings', {
      method: 'POST',
      body: formData,
    });
  },

  toggleMaintenance(underMaintenance: boolean, maintenanceMessage?: string) {
    return fetchApi<SiteSettingsResponse>('/api/admin/settings/maintenance', {
      method: 'POST',
      body: JSON.stringify({
        under_maintenance: underMaintenance,
        maintenance_message: maintenanceMessage ?? null,
      }),
    });
  },

  upsertLoginMedia(formData: FormData) {
    return fetchApi<SiteSettingsResponse>('/api/admin/settings/login-media', {
      method: 'POST',
      body: formData,
    });
  },

  reorderLoginMedia(orderedIds: string[]) {
    return fetchApi<SiteSettingsResponse>('/api/admin/settings/login-media/reorder', {
      method: 'POST',
      body: JSON.stringify({ ordered_ids: orderedIds }),
    });
  },

  deleteLoginMedia(mediaId: string) {
    return fetchApi<SiteSettingsResponse>(`/api/admin/settings/login-media/${mediaId}`, {
      method: 'DELETE',
    });
  },

  getPublicLoginMedia() {
    return fetchApi<PublicLoginMediaResponse>('/api/admin/auth/login-media');
  },
};
