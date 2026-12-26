import type {
  DashboardData,
  NotificationFilter,
  NotificationsData,
  SimpleActionResponse,
} from '../types/dashboard';

async function requestJson<T>(url: string, init?: RequestInit): Promise<{ status: number; data: T }> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const data = (await response.json()) as T;
  return { status: response.status, data };
}

export const adminDashboardApi = {
  getDashboard() {
    return requestJson<DashboardData>('/api/admin/dashboard', { method: 'GET' });
  },

  getNotifications(filter: NotificationFilter = 'all') {
    const params = new URLSearchParams({ filter });
    return requestJson<NotificationsData>(`/api/admin/notifications?${params.toString()}`, {
      method: 'GET',
    });
  },

  markNotificationRead(id: string) {
    return requestJson<SimpleActionResponse>(`/api/admin/notifications/${id}/read`, {
      method: 'POST',
    });
  },

  markAllNotificationsRead() {
    return requestJson<SimpleActionResponse>('/api/admin/notifications/read-all', {
      method: 'POST',
    });
  },

  moderateReview(id: string, action: 'approve' | 'reject') {
    return requestJson<SimpleActionResponse>(`/api/admin/reviews/${id}/moderate`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  updateEnquiryStatus(id: string, status: 'OPEN' | 'REPLIED' | 'CLOSED', adminReply?: string) {
    return requestJson<SimpleActionResponse>(`/api/admin/enquiries/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, admin_reply: adminReply ?? null }),
    });
  },

  changePassword(currentPassword: string, newPassword: string) {
    return requestJson<SimpleActionResponse>('/api/admin/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    });
  },
};
