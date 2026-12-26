import { create } from 'zustand';
import { adminCustomersApi } from '../api/adminCustomers';
import type { Pagination } from '../types/catalog';
import type { CustomerDetail, CustomerKpiCard, CustomerListItem } from '../types/customers';

interface ToastState {
  kind: 'success' | 'error';
  text: string;
}

interface CustomersStore {
  kpiCards: CustomerKpiCard[];
  customers: CustomerListItem[];
  pagination: Pagination;
  loading: boolean;
  toast: ToastState | null;

  search: string;
  authProviderFilter: string;
  genderFilter: string;
  statusFilter: string;
  ordersFilter: string;

  activeCustomer: CustomerDetail | null;
  detailLoading: boolean;

  setToast: (toast: ToastState | null) => void;
  setSearch: (search: string) => void;
  setFilters: (partial: {
    authProviderFilter?: string;
    genderFilter?: string;
    statusFilter?: string;
    ordersFilter?: string;
  }) => void;
  clearFilters: () => void;
  fetchCustomers: (override?: { page?: number; limit?: number }) => Promise<void>;
  openCustomerDrawer: (id: string) => Promise<void>;
  setActiveCustomer: (customer: CustomerDetail | null) => void;
}

const DEFAULT_PAGINATION: Pagination = { page: 1, limit: 10, total_items: 0, total_pages: 1 };

export const useCustomersStore = create<CustomersStore>((set, get) => ({
  kpiCards: [],
  customers: [],
  pagination: DEFAULT_PAGINATION,
  loading: false,
  toast: null,

  search: '',
  authProviderFilter: 'ALL',
  genderFilter: 'ALL',
  statusFilter: 'ALL',
  ordersFilter: 'ALL',

  activeCustomer: null,
  detailLoading: false,

  setToast: (toast) => set({ toast }),
  setSearch: (search) => set({ search }),

  setFilters: (partial) => {
    set({ ...partial });
    void get().fetchCustomers({ page: 1 });
  },

  clearFilters: () => {
    set({
      search: '',
      authProviderFilter: 'ALL',
      genderFilter: 'ALL',
      statusFilter: 'ALL',
      ordersFilter: 'ALL',
    });
    void get().fetchCustomers({ page: 1 });
  },

  fetchCustomers: async (override) => {
    const s = get();
    const page = override?.page ?? s.pagination.page;
    const limit = override?.limit ?? s.pagination.limit;
    set({ loading: true });
    const res = await adminCustomersApi.listCustomers({
      search: s.search,
      auth_provider: s.authProviderFilter,
      gender: s.genderFilter,
      status: s.statusFilter,
      orders_filter: s.ordersFilter,
      page,
      limit,
    });
    if (res.ok && res.data) {
      set({
        kpiCards: res.data.kpi_cards,
        customers: res.data.items,
        pagination: res.data.pagination,
        loading: false,
      });
    } else {
      set({
        loading: false,
        toast: { kind: 'error', text: res.error?.message ?? 'Failed to load customers.' },
      });
    }
  },

  openCustomerDrawer: async (id) => {
    set({ detailLoading: true });
    const res = await adminCustomersApi.getCustomerDetail(id);
    if (res.ok && res.data) {
      set({ activeCustomer: res.data, detailLoading: false });
    } else {
      set({
        detailLoading: false,
        toast: { kind: 'error', text: res.error?.message ?? 'Failed to load customer profile.' },
      });
    }
  },

  setActiveCustomer: (activeCustomer) => set({ activeCustomer }),
}));
