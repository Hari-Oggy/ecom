import { create } from 'zustand';
import { adminSeoApi } from '../api/adminSeo';
import type { Pagination } from '../types/catalog';
import type { AdminSeoItem, SeoKpiCard } from '../types/seo';

interface ToastState {
  kind: 'success' | 'error';
  text: string;
}

interface SeoStore {
  kpiCards: SeoKpiCard[];
  routes: AdminSeoItem[];
  pagination: Pagination;
  loading: boolean;
  toast: ToastState | null;

  search: string;
  entityTypeFilter: string;
  healthFilter: string;
  robotsFilter: string;

  setToast: (toast: ToastState | null) => void;
  setSearch: (search: string) => void;
  setFilters: (p: { entityTypeFilter?: string; healthFilter?: string; robotsFilter?: string }) => void;
  clearFilters: () => void;
  fetchRoutes: (override?: { page?: number; limit?: number }) => Promise<void>;
}

const DEFAULT_PAGINATION: Pagination = { page: 1, limit: 10, total_items: 0, total_pages: 1 };

export const useSeoStore = create<SeoStore>((set, get) => ({
  kpiCards: [],
  routes: [],
  pagination: DEFAULT_PAGINATION,
  loading: false,
  toast: null,

  search: '',
  entityTypeFilter: 'ALL',
  healthFilter: 'ALL',
  robotsFilter: 'ALL',

  setToast: (toast) => set({ toast }),
  setSearch: (search) => set({ search }),
  setFilters: (p) => {
    set({ ...p });
    void get().fetchRoutes({ page: 1 });
  },
  clearFilters: () => {
    set({ search: '', entityTypeFilter: 'ALL', healthFilter: 'ALL', robotsFilter: 'ALL' });
    void get().fetchRoutes({ page: 1 });
  },

  fetchRoutes: async (override) => {
    const s = get();
    set({ loading: true });
    const res = await adminSeoApi.listRoutes({
      search: s.search,
      entity_type: s.entityTypeFilter,
      health: s.healthFilter,
      robots: s.robotsFilter,
      page: override?.page ?? s.pagination.page,
      limit: override?.limit ?? s.pagination.limit,
    });
    if (res.ok && res.data) {
      set({
        kpiCards: res.data.kpi_cards,
        routes: res.data.items,
        pagination: res.data.pagination,
        loading: false,
      });
    } else {
      set({
        loading: false,
        toast: { kind: 'error', text: res.error?.message ?? 'Failed to load SEO routes.' },
      });
    }
  },
}));
