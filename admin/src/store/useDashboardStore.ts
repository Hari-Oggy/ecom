import { create } from 'zustand';
import { adminDashboardApi } from '../api/adminDashboard';
import type {
  DashboardData,
  NotificationFilter,
  NotificationsData,
} from '../types/dashboard';

interface DashboardState {
  dashboard: DashboardData | null;
  loading: boolean;
  error: string | null;

  notifications: NotificationsData | null;
  notifLoading: boolean;
  notifFilter: NotificationFilter;
  searchQuery: string;
  actionToast: { kind: 'success' | 'error'; text: string } | null;

  setSearchQuery: (q: string) => void;
  setNotifFilter: (filter: NotificationFilter) => void;
  clearToast: () => void;

  fetchDashboard: () => Promise<void>;
  fetchNotifications: (filter?: NotificationFilter) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  moderateReview: (id: string, action: 'approve' | 'reject') => Promise<boolean>;
  updateEnquiryStatus: (id: string, status: 'OPEN' | 'REPLIED' | 'CLOSED', reply?: string) => Promise<boolean>;
}

export const useDashboardStore = create<DashboardState>((set, get) => ({
  dashboard: null,
  loading: false,
  error: null,

  notifications: null,
  notifLoading: false,
  notifFilter: 'all',
  searchQuery: '',
  actionToast: null,

  setSearchQuery: (q) => set({ searchQuery: q }),
  setNotifFilter: (filter) => {
    set({ notifFilter: filter });
    void get().fetchNotifications(filter);
  },
  clearToast: () => set({ actionToast: null }),

  fetchDashboard: async () => {
    set({ loading: true, error: null });
    try {
      const { status, data } = await adminDashboardApi.getDashboard();
      if (status === 200) {
        set({ dashboard: data, loading: false });
        return;
      }
      set({ loading: false, error: 'Unable to load dashboard metrics from server.' });
    } catch {
      set({ loading: false, error: 'Network error while fetching dashboard metrics.' });
    }
  },

  fetchNotifications: async (filter) => {
    const activeFilter = filter ?? get().notifFilter;
    set({ notifLoading: true });
    try {
      const { status, data } = await adminDashboardApi.getNotifications(activeFilter);
      if (status === 200) {
        set({ notifications: data, notifLoading: false });
        return;
      }
      set({ notifLoading: false });
    } catch {
      set({ notifLoading: false });
    }
  },

  markNotificationRead: async (id) => {
    try {
      const { status } = await adminDashboardApi.markNotificationRead(id);
      if (status === 200) {
        await Promise.all([get().fetchNotifications(), get().fetchDashboard()]);
      }
    } catch {
      set({ actionToast: { kind: 'error', text: 'Failed to mark notification as read.' } });
    }
  },

  markAllRead: async () => {
    try {
      const { status, data } = await adminDashboardApi.markAllNotificationsRead();
      if (status === 200) {
        set({ actionToast: { kind: 'success', text: data.message } });
        await Promise.all([get().fetchNotifications(), get().fetchDashboard()]);
      }
    } catch {
      set({ actionToast: { kind: 'error', text: 'Failed to mark notifications as read.' } });
    }
  },

  moderateReview: async (id, action) => {
    try {
      const { status, data } = await adminDashboardApi.moderateReview(id, action);
      if (status === 200 && data.success) {
        set({ actionToast: { kind: 'success', text: data.message } });
        await Promise.all([get().fetchDashboard(), get().fetchNotifications()]);
        return true;
      }
      set({ actionToast: { kind: 'error', text: data.message || 'Review update failed.' } });
      return false;
    } catch {
      set({ actionToast: { kind: 'error', text: 'Network error updating review.' } });
      return false;
    }
  },

  updateEnquiryStatus: async (id, nextStatus, reply) => {
    try {
      const { status, data } = await adminDashboardApi.updateEnquiryStatus(id, nextStatus, reply);
      if (status === 200 && data.success) {
        set({ actionToast: { kind: 'success', text: data.message } });
        await Promise.all([get().fetchDashboard(), get().fetchNotifications()]);
        return true;
      }
      set({ actionToast: { kind: 'error', text: data.message || 'Enquiry update failed.' } });
      return false;
    } catch {
      set({ actionToast: { kind: 'error', text: 'Network error updating enquiry.' } });
      return false;
    }
  },
}));
