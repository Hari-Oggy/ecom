import { create } from 'zustand';
import { adminCatalogApi } from '../api/adminCatalog';
import type {
  CatalogKpiCard,
  CatalogTab,
  CategoryItem,
  FabricTypeItem,
  Pagination,
  ProductItem,
} from '../types/catalog';

const EMPTY_PAGINATION: Pagination = { page: 1, limit: 10, total_items: 0, total_pages: 1 };

interface CatalogState {
  activeTab: CatalogTab;
  search: string;
  toast: { kind: 'success' | 'error'; text: string } | null;

  // Products
  kpiCards: CatalogKpiCard[];
  products: ProductItem[];
  productsPagination: Pagination;
  productsLoading: boolean;
  categoryFilter: string;
  fabricFilter: string;
  stockFilter: string;
  sortBy: string;

  // Categories (paginated table + full dropdown list)
  categories: CategoryItem[];
  categoriesPagination: Pagination;
  categoriesLoading: boolean;
  allCategories: CategoryItem[];

  // Fabric types (paginated table + full dropdown list)
  fabrics: FabricTypeItem[];
  fabricsPagination: Pagination;
  fabricsLoading: boolean;
  allFabrics: FabricTypeItem[];

  // Active slide-over product
  drawerProductId: string | null;

  setActiveTab: (tab: CatalogTab) => void;
  setSearch: (q: string) => void;
  setToast: (toast: { kind: 'success' | 'error'; text: string } | null) => void;
  setProductFilters: (patch: {
    categoryFilter?: string;
    fabricFilter?: string;
    stockFilter?: string;
    sortBy?: string;
  }) => void;
  clearProductFilters: () => void;
  setDrawerProductId: (id: string | null) => void;

  fetchProducts: (opts?: { page?: number; limit?: number }) => Promise<void>;
  fetchCategories: (opts?: { page?: number; limit?: number }) => Promise<void>;
  fetchAllCategories: () => Promise<void>;
  fetchFabrics: (opts?: { page?: number; limit?: number }) => Promise<void>;
  fetchAllFabrics: () => Promise<void>;
  refreshAll: () => Promise<void>;
}

export const useCatalogStore = create<CatalogState>((set, get) => ({
  activeTab: 'products',
  search: '',
  toast: null,

  kpiCards: [],
  products: [],
  productsPagination: EMPTY_PAGINATION,
  productsLoading: false,
  categoryFilter: 'ALL',
  fabricFilter: 'ALL',
  stockFilter: 'ALL',
  sortBy: 'NEWEST',

  categories: [],
  categoriesPagination: EMPTY_PAGINATION,
  categoriesLoading: false,
  allCategories: [],

  fabrics: [],
  fabricsPagination: EMPTY_PAGINATION,
  fabricsLoading: false,
  allFabrics: [],

  drawerProductId: null,

  setActiveTab: (tab) => set({ activeTab: tab }),
  setSearch: (q) => set({ search: q }),
  setToast: (toast) => set({ toast }),

  setProductFilters: (patch) => {
    set({ ...patch });
    void get().fetchProducts({ page: 1 });
  },

  clearProductFilters: () => {
    set({
      search: '',
      categoryFilter: 'ALL',
      fabricFilter: 'ALL',
      stockFilter: 'ALL',
      sortBy: 'NEWEST',
    });
    void get().fetchProducts({ page: 1 });
  },

  setDrawerProductId: (id) => set({ drawerProductId: id }),

  fetchProducts: async (opts) => {
    const state = get();
    const page = opts?.page ?? state.productsPagination.page;
    const limit = opts?.limit ?? state.productsPagination.limit;
    set({ productsLoading: true });
    try {
      const res = await adminCatalogApi.listProducts({
        search: state.search,
        category_id: state.categoryFilter,
        fabric_type: state.fabricFilter,
        stock: state.stockFilter,
        sort: state.sortBy,
        page,
        limit,
      });
      if (res.ok && res.data) {
        set({
          kpiCards: res.data.kpi_cards,
          products: res.data.items,
          productsPagination: res.data.pagination,
          productsLoading: false,
        });
      } else {
        set({
          productsLoading: false,
          toast: { kind: 'error', text: res.error?.message ?? 'Failed to load products.' },
        });
      }
    } catch {
      set({ productsLoading: false, toast: { kind: 'error', text: 'Network error loading products.' } });
    }
  },

  fetchCategories: async (opts) => {
    const state = get();
    const page = opts?.page ?? state.categoriesPagination.page;
    const limit = opts?.limit ?? state.categoriesPagination.limit;
    set({ categoriesLoading: true });
    try {
      const res = await adminCatalogApi.listCategories({ search: state.search, page, limit });
      if (res.ok && res.data) {
        set({
          categories: res.data.items,
          categoriesPagination: res.data.pagination,
          categoriesLoading: false,
        });
      } else {
        set({
          categoriesLoading: false,
          toast: { kind: 'error', text: res.error?.message ?? 'Failed to load categories.' },
        });
      }
    } catch {
      set({ categoriesLoading: false });
    }
  },

  fetchAllCategories: async () => {
    try {
      const res = await adminCatalogApi.listCategories({ page: 1, limit: 100 });
      if (res.ok && res.data) {
        set({ allCategories: res.data.items });
      }
    } catch {
      // handled silently for dropdown refresh
    }
  },

  fetchFabrics: async (opts) => {
    const state = get();
    const page = opts?.page ?? state.fabricsPagination.page;
    const limit = opts?.limit ?? state.fabricsPagination.limit;
    set({ fabricsLoading: true });
    try {
      const res = await adminCatalogApi.listFabricTypes({ search: state.search, page, limit });
      if (res.ok && res.data) {
        set({
          fabrics: res.data.items,
          fabricsPagination: res.data.pagination,
          fabricsLoading: false,
        });
      } else {
        set({
          fabricsLoading: false,
          toast: { kind: 'error', text: res.error?.message ?? 'Failed to load fabric types.' },
        });
      }
    } catch {
      set({ fabricsLoading: false });
    }
  },

  fetchAllFabrics: async () => {
    try {
      const res = await adminCatalogApi.listFabricTypes({ page: 1, limit: 100 });
      if (res.ok && res.data) {
        set({ allFabrics: res.data.items });
      }
    } catch {
      // handled silently for dropdown refresh
    }
  },

  refreshAll: async () => {
    const s = get();
    await Promise.all([
      s.fetchProducts(),
      s.fetchCategories(),
      s.fetchAllCategories(),
      s.fetchFabrics(),
      s.fetchAllFabrics(),
    ]);
  },
}));
