import { create } from 'zustand';
import { adminOrdersApi } from '../api/adminOrders';
import type { Pagination } from '../types/catalog';
import type {
  LookupCustomer,
  LookupProduct,
  OrderDetail,
  OrderKpiCard,
  OrderModalTab,
  OrderSummaryItem,
} from '../types/orders';

const EMPTY_PAGINATION: Pagination = { page: 1, limit: 10, total_items: 0, total_pages: 1 };

interface OrdersState {
  kpiCards: OrderKpiCard[];
  orders: OrderSummaryItem[];
  pagination: Pagination;
  loading: boolean;
  toast: { kind: 'success' | 'error'; text: string } | null;

  search: string;
  statusFilter: string;
  paymentFilter: string;
  carrierFilter: string;
  activeKpiKey: string;

  activeOrder: OrderDetail | null;
  detailLoading: boolean;
  detailTab: OrderModalTab;

  customers: LookupCustomer[];
  products: LookupProduct[];

  setToast: (toast: { kind: 'success' | 'error'; text: string } | null) => void;
  setSearch: (q: string) => void;
  setDetailTab: (tab: OrderModalTab) => void;
  setActiveOrder: (order: OrderDetail | null) => void;
  setFilters: (patch: {
    statusFilter?: string;
    paymentFilter?: string;
    carrierFilter?: string;
    activeKpiKey?: string;
  }) => void;
  clearFilters: () => void;

  fetchOrders: (opts?: { page?: number; limit?: number }) => Promise<void>;
  openOrderModal: (orderId: string, tab: OrderModalTab) => Promise<void>;
  fetchLookups: () => Promise<void>;
}

export const useOrdersStore = create<OrdersState>((set, get) => ({
  kpiCards: [],
  orders: [],
  pagination: EMPTY_PAGINATION,
  loading: false,
  toast: null,

  search: '',
  statusFilter: 'ALL',
  paymentFilter: 'ALL',
  carrierFilter: 'ALL',
  activeKpiKey: 'ALL',

  activeOrder: null,
  detailLoading: false,
  detailTab: 'summary',

  customers: [],
  products: [],

  setToast: (toast) => set({ toast }),
  setSearch: (q) => set({ search: q }),
  setDetailTab: (tab) => set({ detailTab: tab }),
  setActiveOrder: (order) => set({ activeOrder: order }),

  setFilters: (patch) => {
    set({ ...patch });
    void get().fetchOrders({ page: 1 });
  },

  clearFilters: () => {
    set({
      search: '',
      statusFilter: 'ALL',
      paymentFilter: 'ALL',
      carrierFilter: 'ALL',
      activeKpiKey: 'ALL',
    });
    void get().fetchOrders({ page: 1 });
  },

  fetchOrders: async (opts) => {
    const s = get();
    const page = opts?.page ?? s.pagination.page;
    const limit = opts?.limit ?? s.pagination.limit;
    set({ loading: true });
    try {
      const res = await adminOrdersApi.listOrders({
        search: s.search,
        status: s.statusFilter,
        payment_filter: s.paymentFilter,
        carrier: s.carrierFilter,
        page,
        limit,
      });
      if (res.ok && res.data) {
        set({
          kpiCards: res.data.kpi_cards,
          orders: res.data.items,
          pagination: res.data.pagination,
          loading: false,
        });
      } else {
        set({
          loading: false,
          toast: { kind: 'error', text: res.error?.message ?? 'Failed to load orders.' },
        });
      }
    } catch {
      set({ loading: false, toast: { kind: 'error', text: 'Network error loading orders.' } });
    }
  },

  openOrderModal: async (orderId, tab) => {
    set({ detailTab: tab, detailLoading: true });
    const res = await adminOrdersApi.getOrderDetail(orderId);
    if (res.ok && res.data) {
      set({ activeOrder: res.data.data, detailLoading: false });
    } else {
      set({
        detailLoading: false,
        toast: { kind: 'error', text: res.error?.message ?? 'Could not load order details.' },
      });
    }
  },

  fetchLookups: async () => {
    const res = await adminOrdersApi.getLookupOptions();
    if (res.ok && res.data) {
      set({ customers: res.data.customers, products: res.data.products });
    }
  },
}));
