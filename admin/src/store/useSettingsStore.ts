import { create } from 'zustand';
import { adminSettingsApi } from '../api/adminSettings';
import type { SiteSettings } from '../types/settings';

interface ToastState {
  kind: 'success' | 'error';
  text: string;
}

interface SettingsStore {
  settings: SiteSettings | null;
  loading: boolean;
  toast: ToastState | null;

  setToast: (toast: ToastState | null) => void;
  setSettings: (settings: SiteSettings) => void;
  fetchSettings: () => Promise<void>;
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  settings: null,
  loading: false,
  toast: null,

  setToast: (toast) => set({ toast }),
  setSettings: (settings) => set({ settings }),

  fetchSettings: async () => {
    set({ loading: true });
    const res = await adminSettingsApi.getSettings();
    if (res.ok && res.data) {
      set({ settings: res.data.settings, loading: false });
    } else {
      set({
        loading: false,
        toast: { kind: 'error', text: res.error?.message ?? 'Failed to load site settings.' },
      });
    }
  },
}));
