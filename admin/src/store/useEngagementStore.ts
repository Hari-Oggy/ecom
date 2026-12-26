import { create } from 'zustand';
import { adminEngagementApi } from '../api/adminEngagement';
import type { Pagination } from '../types/catalog';
import type { AdminEnquiryItem, AdminReviewItem, EngagementKpiCard } from '../types/engagement';

interface ToastState {
  kind: 'success' | 'error';
  text: string;
}

interface EngagementStore {
  activeTab: 'reviews' | 'enquiries';
  totalReviewsAll: number;
  totalEnquiriesAll: number;
  toast: ToastState | null;

  reviewKpis: EngagementKpiCard[];
  reviews: AdminReviewItem[];
  reviewsPagination: Pagination;
  reviewsLoading: boolean;
  reviewSearch: string;
  reviewStatus: string;
  reviewRating: string;
  reviewVerified: string;

  enquiryKpis: EngagementKpiCard[];
  enquiries: AdminEnquiryItem[];
  enquiriesPagination: Pagination;
  enquiriesLoading: boolean;
  enquirySearch: string;
  enquiryStatus: string;
  enquiryType: string;

  setToast: (toast: ToastState | null) => void;
  setActiveTab: (tab: 'reviews' | 'enquiries') => void;
  setReviewSearch: (search: string) => void;
  setReviewFilters: (p: { reviewStatus?: string; reviewRating?: string; reviewVerified?: string }) => void;
  clearReviewFilters: () => void;
  fetchReviews: (override?: { page?: number; limit?: number }) => Promise<void>;

  setEnquirySearch: (search: string) => void;
  setEnquiryFilters: (p: { enquiryStatus?: string; enquiryType?: string }) => void;
  clearEnquiryFilters: () => void;
  fetchEnquiries: (override?: { page?: number; limit?: number }) => Promise<void>;
}

const DEFAULT_PAGINATION: Pagination = { page: 1, limit: 10, total_items: 0, total_pages: 1 };

export const useEngagementStore = create<EngagementStore>((set, get) => ({
  activeTab: 'reviews',
  totalReviewsAll: 0,
  totalEnquiriesAll: 0,
  toast: null,

  reviewKpis: [],
  reviews: [],
  reviewsPagination: DEFAULT_PAGINATION,
  reviewsLoading: false,
  reviewSearch: '',
  reviewStatus: 'ALL',
  reviewRating: 'ALL',
  reviewVerified: 'ALL',

  enquiryKpis: [],
  enquiries: [],
  enquiriesPagination: DEFAULT_PAGINATION,
  enquiriesLoading: false,
  enquirySearch: '',
  enquiryStatus: 'ALL',
  enquiryType: 'ALL',

  setToast: (toast) => set({ toast }),
  setActiveTab: (activeTab) => set({ activeTab }),

  setReviewSearch: (reviewSearch) => set({ reviewSearch }),
  setReviewFilters: (p) => {
    set({ ...p });
    void get().fetchReviews({ page: 1 });
  },
  clearReviewFilters: () => {
    set({ reviewSearch: '', reviewStatus: 'ALL', reviewRating: 'ALL', reviewVerified: 'ALL' });
    void get().fetchReviews({ page: 1 });
  },
  fetchReviews: async (override) => {
    const s = get();
    set({ reviewsLoading: true });
    const res = await adminEngagementApi.listReviews({
      search: s.reviewSearch,
      status: s.reviewStatus,
      rating: s.reviewRating,
      verified: s.reviewVerified,
      page: override?.page ?? s.reviewsPagination.page,
      limit: override?.limit ?? s.reviewsPagination.limit,
    });
    if (res.ok && res.data) {
      set({
        reviewKpis: res.data.kpi_cards,
        reviews: res.data.items,
        reviewsPagination: res.data.pagination,
        totalReviewsAll: res.data.total_reviews_all,
        totalEnquiriesAll: res.data.total_enquiries_all,
        reviewsLoading: false,
      });
    } else {
      set({
        reviewsLoading: false,
        toast: { kind: 'error', text: res.error?.message ?? 'Failed to load reviews.' },
      });
    }
  },

  setEnquirySearch: (enquirySearch) => set({ enquirySearch }),
  setEnquiryFilters: (p) => {
    set({ ...p });
    void get().fetchEnquiries({ page: 1 });
  },
  clearEnquiryFilters: () => {
    set({ enquirySearch: '', enquiryStatus: 'ALL', enquiryType: 'ALL' });
    void get().fetchEnquiries({ page: 1 });
  },
  fetchEnquiries: async (override) => {
    const s = get();
    set({ enquiriesLoading: true });
    const res = await adminEngagementApi.listEnquiries({
      search: s.enquirySearch,
      status: s.enquiryStatus,
      enquiry_type: s.enquiryType,
      page: override?.page ?? s.enquiriesPagination.page,
      limit: override?.limit ?? s.enquiriesPagination.limit,
    });
    if (res.ok && res.data) {
      set({
        enquiryKpis: res.data.kpi_cards,
        enquiries: res.data.items,
        enquiriesPagination: res.data.pagination,
        totalReviewsAll: res.data.total_reviews_all,
        totalEnquiriesAll: res.data.total_enquiries_all,
        enquiriesLoading: false,
      });
    } else {
      set({
        enquiriesLoading: false,
        toast: { kind: 'error', text: res.error?.message ?? 'Failed to load enquiries.' },
      });
    }
  },
}));
