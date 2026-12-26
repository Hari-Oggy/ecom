import { create } from 'zustand';
import { adminBannersApi } from '../api/adminBanners';
import type { BannerItem, BannerKpiCard } from '../types/banners';
import type { Pagination } from '../types/catalog';

interface ToastState {
  kind: 'success' | 'error';
  text: string;
}

interface BannersStore {
  kpiCards: BannerKpiCard[];
  banners: BannerItem[];
  pagination: Pagination;
  loading: boolean;
  toast: ToastState | null;

  search: string;
  displayTypeFilter: string;
  statusFilter: string;
  mediaTypeFilter: string;
  viewMode: 'table' | 'cards';

  setToast: (toast: ToastState | null) => void;
  setSearch: (search: string) => void;
  setViewMode: (mode: 'table' | 'cards') => void;
  setFilters: (p: {
    displayTypeFilter?: string;
    statusFilter?: string;
    mediaTypeFilter?: string;
  }) => void;
  clearFilters: () => void;
  fetchBanners: (override?: { page?: number; limit?: number }) => Promise<void>;
}

const DEFAULT_PAGINATION: Pagination = { page: 1, limit: 10, total_items: 0, total_pages: 1 };

export const useBannersStore = create<BannersStore>((set, get) => ({
  kpiCards: [],
  banners: [],
  pagination: DEFAULT_PAGINATION,
  loading: false,
  toast: null,

  search: '',
  displayTypeFilter: 'ALL',
  statusFilter: 'ALL',
  mediaTypeFilter: 'ALL',
  viewMode: 'table',

  setToast: (toast) => set({ toast }),
  setSearch: (search) => set({ search }),
  setViewMode: (viewMode) => set({ viewMode }),

  setFilters: (p) => {
    set({ ...p });
    void get().fetchBanners({ page: 1 });
  },

  clearFilters: () => {
    set({ search: '', displayTypeFilter: 'ALL', statusFilter: 'ALL', mediaTypeFilter: 'ALL' });
    void get().fetchBanners({ page: 1 });
  },

  fetchBanners: async (override) => {
    const s = get();
    set({ loading: true });
    const res = await adminBannersApi.listBanners({
      search: s.search,
      display_type: s.displayTypeFilter,
      status: s.statusFilter,
      media_type: s.mediaTypeFilter,
      page: override?.page ?? s.pagination.page,
      limit: override?.limit ?? s.pagination.limit,
    });
    if (res.ok && res.data) {
      set({
        kpiCards: res.data.kpi_cards,
        banners: res.data.items,
        pagination: res.data.pagination,
        loading: false,
      });
    } else {
      set({
        loading: false,
        toast: { kind: 'error', text: res.error?.message ?? 'Failed to load banners.' },
      });
    }
  },
}));
