import { useEffect, useState, type FormEvent } from 'react';
import { adminEngagementApi } from '../api/adminEngagement';
import { AdminLayout } from '../components/AdminLayout';
import { DeleteConfirmModal } from '../components/catalog/DeleteConfirmModal';
import { PaginationBar } from '../components/catalog/PaginationBar';
import { useEngagementStore } from '../store/useEngagementStore';
import type { AdminEnquiryItem, AdminReviewItem } from '../types/engagement';

const CANNED_REPLIES = [
  {
    label: 'Wholesale Pricing',
    text: 'Thank you for reaching out to Lunara Fashion! We offer tiered wholesale pricing starting at 25 meters per weave. Our team will share the latest rate card shortly.',
  },
  {
    label: 'Restock ETA',
    text: 'Thank you for your interest. This handloom fabric is currently back on the loom and expected to restock within 10–14 business days.',
  },
  {
    label: 'Dispatch Support',
    text: 'We have checked your enquiry with our dispatch desk. Parcels shipped via India Post Speed Post can be tracked using the consignment ID sent in your order confirmation.',
  },
];

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center text-light-warning" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className="material-symbols-outlined text-[16px]" aria-hidden="true">
          {n <= rating ? 'star' : 'star_border'}
        </span>
      ))}
    </span>
  );
}

export function ReviewsEnquiriesPage() {
  const {
    activeTab,
    totalReviewsAll,
    totalEnquiriesAll,
    toast,
    reviewKpis,
    reviews,
    reviewsPagination,
    reviewsLoading,
    reviewSearch,
    reviewStatus,
    reviewRating,
    reviewVerified,
    enquiryKpis,
    enquiries,
    enquiriesPagination,
    enquiriesLoading,
    enquirySearch,
    enquiryStatus,
    enquiryType,
    setToast,
    setActiveTab,
    setReviewSearch,
    setReviewFilters,
    clearReviewFilters,
    fetchReviews,
    setEnquirySearch,
    setEnquiryFilters,
    clearEnquiryFilters,
    fetchEnquiries,
  } = useEngagementStore();

  const [selectedReviewIds, setSelectedReviewIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [editingReview, setEditingReview] = useState<AdminReviewItem | null>(null);
  const [revApproved, setRevApproved] = useState(true);
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revVerified, setRevVerified] = useState(false);
  const [revSaving, setRevSaving] = useState(false);

  const [editingEnquiry, setEditingEnquiry] = useState<AdminEnquiryItem | null>(null);
  const [enqStatus, setEnqStatus] = useState('REPLIED');
  const [enqReply, setEnqReply] = useState('');
  const [enqSaving, setEnqSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<
    { kind: 'review'; item: AdminReviewItem } | { kind: 'enquiry'; item: AdminEnquiryItem } | null
  >(null);

  useEffect(() => {
    void fetchReviews();
    void fetchEnquiries();
  }, [fetchReviews, fetchEnquiries]);

  useEffect(() => {
    const t = window.setTimeout(() => void fetchReviews({ page: 1 }), 250);
    return () => window.clearTimeout(t);
  }, [reviewSearch, fetchReviews]);

  useEffect(() => {
    const t = window.setTimeout(() => void fetchEnquiries({ page: 1 }), 250);
    return () => window.clearTimeout(t);
  }, [enquirySearch, fetchEnquiries]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast, setToast]);

  const allSelected = reviews.length > 0 && reviews.every((r) => selectedReviewIds.includes(r.id));
  const toggleAllReviews = () =>
    setSelectedReviewIds(allSelected ? [] : reviews.map((r) => r.id));
  const toggleReview = (id: string) =>
    setSelectedReviewIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const handleBulk = async (action: 'APPROVE' | 'HIDE' | 'DELETE') => {
    if (selectedReviewIds.length === 0) return;
    setBulkBusy(true);
    const res = await adminEngagementApi.bulkModerateReviews(selectedReviewIds, action);
    setBulkBusy(false);
    if (res.ok && res.data) {
      setToast({ kind: 'success', text: res.data.message });
      setSelectedReviewIds([]);
      void fetchReviews();
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Bulk action failed.' });
    }
  };

  const openReviewModal = (item: AdminReviewItem) => {
    setEditingReview(item);
    setRevApproved(item.is_approved);
    setRevRating(item.rating);
    setRevComment(item.comment ?? '');
    setRevVerified(item.is_verified_purchase);
  };

  const handleSaveReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingReview) return;
    setRevSaving(true);
    const res = await adminEngagementApi.upsertReview({
      id: editingReview.id,
      is_approved: revApproved,
      rating: revRating,
      comment: revComment,
      is_verified_purchase: revVerified,
    });
    setRevSaving(false);
    if (res.ok && res.data) {
      setEditingReview(null);
      setToast({ kind: 'success', text: res.data.message });
      void fetchReviews();
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Failed to save review.' });
    }
  };

  const openEnquiryModal = (item: AdminEnquiryItem) => {
    setEditingEnquiry(item);
    setEnqStatus(item.status === 'OPEN' ? 'REPLIED' : item.status);
    setEnqReply(item.admin_reply ?? '');
  };

  const handleSaveEnquiry = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingEnquiry) return;
    setEnqSaving(true);
    const res = await adminEngagementApi.upsertEnquiry({
      id: editingEnquiry.id,
      status: enqStatus,
      admin_reply: enqReply,
    });
    setEnqSaving(false);
    if (res.ok && res.data) {
      setEditingEnquiry(null);
      setToast({ kind: 'success', text: res.data.message });
      void fetchEnquiries();
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Failed to update enquiry.' });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const res =
      deleteTarget.kind === 'review'
        ? await adminEngagementApi.deleteReview(deleteTarget.item.id)
        : await adminEngagementApi.deleteEnquiry(deleteTarget.item.id);
    setDeleteTarget(null);
    if (res.ok && res.data) {
      setToast({ kind: 'success', text: res.data.message });
      if (deleteTarget.kind === 'review') {
        setSelectedReviewIds((prev) => prev.filter((id) => id !== deleteTarget.item.id));
        void fetchReviews();
      } else {
        void fetchEnquiries();
      }
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Delete failed.' });
    }
  };

  const activeKpis = activeTab === 'reviews' ? reviewKpis : enquiryKpis;

  return (
    <AdminLayout
      title="Reviews & Enquiries"
      subtitle="Moderate verified storefront product reviews and respond to bulk or fabric enquiries"
      showSearch={false}
    >
      <div className="flex flex-col gap-gutter-md">
        {toast && (
          <div
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-md border px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm ${
              toast.kind === 'success'
                ? 'bg-light-success-container border-light-success/40 text-light-on-success-container'
                : 'bg-light-error-container border-light-error/40 text-light-on-error-container'
            }`}
          >
            <span className="font-body text-body-sm">{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss toast">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </button>
          </div>
        )}

        {/* Workspace Switcher Tabs */}
        <div className="border-b border-light-outline-variant flex items-center gap-gutter-md">
          <button
            type="button"
            onClick={() => setActiveTab('reviews')}
            className={`pb-gutter-sm font-body text-label-md border-b-2 transition-colors ${
              activeTab === 'reviews'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Product Reviews ({totalReviewsAll})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('enquiries')}
            className={`pb-gutter-sm font-body text-label-md border-b-2 transition-colors ${
              activeTab === 'enquiries'
                ? 'border-light-primary text-light-primary'
                : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Customer Enquiries ({totalEnquiriesAll})
          </button>
        </div>

        {/* 4 Backend KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-sm">
          {activeKpis.map((card) => (
            <div
              key={card.key}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1"
            >
              <span className="font-body text-label-sm text-light-on-surface-variant">
                {card.title}
              </span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {card.value}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {card.subtitle}
              </span>
            </div>
          ))}
        </section>

        {activeTab === 'reviews' ? (
          <>
            <section className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <label className="relative flex items-center w-72">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-md pointer-events-none"
                >
                  search
                </span>
                <input
                  id="reviewSearchInput"
                  name="review_search"
                  type="search"
                  value={reviewSearch}
                  onChange={(e) => setReviewSearch(e.target.value)}
                  placeholder="Search product, customer..."
                  className="w-full rounded-full border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-xs font-body text-body-sm"
                />
              </label>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <select
                  id="reviewStatusFilter"
                  name="review_status"
                  aria-label="Filter reviews by approval"
                  value={reviewStatus}
                  onChange={(e) => setReviewFilters({ reviewStatus: e.target.value })}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PENDING">Pending Approval</option>
                  <option value="APPROVED">Approved Live</option>
                </select>
                <select
                  id="reviewRatingFilter"
                  name="review_rating"
                  aria-label="Filter reviews by rating"
                  value={reviewRating}
                  onChange={(e) => setReviewFilters({ reviewRating: e.target.value })}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
                >
                  <option value="ALL">All Ratings</option>
                  <option value="5">5 Stars</option>
                  <option value="4">4 Stars</option>
                  <option value="3">3 Stars</option>
                  <option value="2">2 Stars</option>
                  <option value="1">1 Star</option>
                </select>
                <select
                  id="reviewVerifiedFilter"
                  name="review_verified"
                  aria-label="Filter by verified purchase"
                  value={reviewVerified}
                  onChange={(e) => setReviewFilters({ reviewVerified: e.target.value })}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
                >
                  <option value="ALL">All Buyers</option>
                  <option value="VERIFIED">Verified Purchase</option>
                  <option value="UNVERIFIED">Unverified</option>
                </select>
                <button
                  type="button"
                  onClick={clearReviewFilters}
                  className="font-body text-label-sm text-light-primary hover:underline"
                >
                  Clear
                </button>
              </div>
            </section>

            {selectedReviewIds.length > 0 && (
              <div className="rounded-md border border-light-primary bg-light-surface-container-low px-gutter-md py-gutter-xs flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="font-body text-label-md text-light-primary">
                  {selectedReviewIds.length} review(s) selected
                </span>
                <div className="flex items-center gap-gutter-xs">
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulk('APPROVE')}
                    className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-sm disabled:opacity-50"
                  >
                    Approve Selected
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulk('HIDE')}
                    className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm disabled:opacity-50"
                  >
                    Hide / Unapprove
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulk('DELETE')}
                    className="px-gutter-sm py-gutter-xs rounded bg-light-error-container text-light-on-error-container font-body text-label-sm disabled:opacity-50"
                  >
                    Delete Selected
                  </button>
                </div>
              </div>
            )}

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[880px]">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="w-10 pl-gutter-md pr-gutter-xs py-gutter-sm">
                        <input
                          type="checkbox"
                          aria-label="Select all reviews"
                          checked={allSelected}
                          onChange={toggleAllReviews}
                          className="w-4 h-4 rounded accent-light-primary"
                        />
                      </th>
                      <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Product</th>
                      <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Customer</th>
                      <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Rating &amp; Comment</th>
                      <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Status</th>
                      <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Date</th>
                      <th className="pl-gutter-xs pr-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {reviews.length > 0 ? (
                      reviews.map((r) => (
                        <tr key={r.id} className="hover:bg-light-surface-container-low/60">
                          <td className="pl-gutter-md pr-gutter-xs py-gutter-sm">
                            <input
                              type="checkbox"
                              aria-label={`Select review by ${r.customer_name}`}
                              checked={selectedReviewIds.includes(r.id)}
                              onChange={() => toggleReview(r.id)}
                              className="w-4 h-4 rounded accent-light-primary"
                            />
                          </td>
                          <td className="px-gutter-xs py-gutter-sm">
                            <div className="font-body text-label-md text-light-on-surface max-w-[200px] truncate">
                              {r.product_name}
                            </div>
                          </td>
                          <td className="px-gutter-xs py-gutter-sm">
                            <div className="font-body text-body-sm text-light-on-surface">{r.customer_name}</div>
                            {r.is_verified_purchase && (
                              <span className="font-body text-[11px] text-light-success">Verified Buyer</span>
                            )}
                          </td>
                          <td className="px-gutter-xs py-gutter-sm max-w-[300px]">
                            <Stars rating={r.rating} />
                            <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                              {r.comment || 'No written comment.'}
                            </p>
                          </td>
                          <td className="px-gutter-xs py-gutter-sm">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full font-body text-label-sm ${
                                r.is_approved
                                  ? 'bg-light-success-container text-light-on-success-container'
                                  : 'bg-light-warning-container text-light-on-warning-container'
                              }`}
                            >
                              {r.is_approved ? 'Approved' : 'Pending'}
                            </span>
                          </td>
                          <td className="px-gutter-xs py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                            {new Date(r.created_at).toLocaleDateString()}
                          </td>
                          <td className="pl-gutter-xs pr-gutter-md py-gutter-sm text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openReviewModal(r)}
                              title="Moderate Review"
                              className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-primary"
                            >
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'review', item: r })}
                              title="Delete Review"
                              className="p-1.5 rounded hover:bg-light-error-container text-light-on-surface-variant hover:text-light-error"
                            >
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">delete</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-gutter-md py-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant"
                        >
                          {reviewsLoading ? 'Loading reviews...' : 'No product reviews found.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                pagination={reviewsPagination}
                itemLabel="reviews"
                onPageChange={(page) => void fetchReviews({ page })}
                onLimitChange={(limit) => void fetchReviews({ page: 1, limit })}
              />
            </section>
          </>
        ) : (
          <>
            <section className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <label className="relative flex items-center w-64">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-md pointer-events-none"
                >
                  search
                </span>
                <input
                  id="enquirySearchInput"
                  name="enquiry_search"
                  type="search"
                  value={enquirySearch}
                  onChange={(e) => setEnquirySearch(e.target.value)}
                  placeholder="Search subject, sender, product..."
                  className="w-full rounded-full border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-xs font-body text-body-sm"
                />
              </label>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <select
                  id="enquiryStatusFilter"
                  name="enquiry_status"
                  aria-label="Filter enquiries by status"
                  value={enquiryStatus}
                  onChange={(e) => setEnquiryFilters({ enquiryStatus: e.target.value })}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="OPEN">Open</option>
                  <option value="REPLIED">Replied</option>
                  <option value="CLOSED">Closed</option>
                </select>
                <select
                  id="enquiryTypeFilter"
                  name="enquiry_type"
                  aria-label="Filter enquiries by type"
                  value={enquiryType}
                  onChange={(e) => setEnquiryFilters({ enquiryType: e.target.value })}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
                >
                  <option value="ALL">All Types</option>
                  <option value="GENERAL">General</option>
                  <option value="BULK">Bulk / Wholesale</option>
                  <option value="PRODUCT">Product Specific</option>
                </select>
                <button
                  type="button"
                  onClick={clearEnquiryFilters}
                  className="font-body text-label-sm text-light-primary hover:underline"
                >
                  Clear
                </button>
              </div>
            </section>

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[880px]">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="pl-gutter-md pr-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Enquiry &amp; Subject</th>
                      <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Sender</th>
                      <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Linked Product</th>
                      <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Status</th>
                      <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Updated / Replied By</th>
                      <th className="pl-gutter-xs pr-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {enquiries.length > 0 ? (
                      enquiries.map((enq) => (
                        <tr key={enq.id} className="hover:bg-light-surface-container-low/60">
                          <td className="pl-gutter-md pr-gutter-xs py-gutter-sm max-w-[260px]">
                            <div className="flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-light-surface-container font-mono text-[10px] uppercase text-light-on-surface-variant">
                                {enq.enquiry_type}
                              </span>
                              <span className="font-body text-label-md text-light-on-surface truncate">
                                {enq.subject}
                              </span>
                            </div>
                            <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                              {enq.message}
                            </p>
                          </td>
                          <td className="px-gutter-xs py-gutter-sm">
                            <div className="font-body text-body-sm text-light-on-surface">{enq.name}</div>
                            <div className="font-body text-body-sm text-light-on-surface-variant">{enq.email}</div>
                          </td>
                          <td className="px-gutter-xs py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                            {enq.product_name ?? '—'}
                          </td>
                          <td className="px-gutter-xs py-gutter-sm">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full font-body text-label-sm ${
                                enq.status === 'CLOSED'
                                  ? 'bg-light-success-container text-light-on-success-container'
                                  : enq.status === 'REPLIED'
                                    ? 'bg-light-secondary-container text-light-on-secondary-container'
                                    : 'bg-light-warning-container text-light-on-warning-container'
                              }`}
                            >
                              {enq.status}
                            </span>
                          </td>
                          <td className="px-gutter-xs py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                            {enq.replied_by_name ? (
                              <div>
                                <div>{enq.replied_by_name}</div>
                                <div className="text-[12px]">
                                  {enq.replied_at ? new Date(enq.replied_at).toLocaleDateString() : ''}
                                </div>
                              </div>
                            ) : (
                              <span>{new Date(enq.created_at).toLocaleDateString()}</span>
                            )}
                          </td>
                          <td className="pl-gutter-xs pr-gutter-md py-gutter-sm text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEnquiryModal(enq)}
                              title="Reply / Update Status"
                              className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-primary"
                            >
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">reply</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'enquiry', item: enq })}
                              title="Delete Enquiry"
                              className="p-1.5 rounded hover:bg-light-error-container text-light-on-surface-variant hover:text-light-error"
                            >
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">delete</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-gutter-md py-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant"
                        >
                          {enquiriesLoading ? 'Loading enquiries...' : 'No customer enquiries found.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                pagination={enquiriesPagination}
                itemLabel="enquiries"
                onPageChange={(page) => void fetchEnquiries({ page })}
                onLimitChange={(limit) => void fetchEnquiries({ page: 1, limit })}
              />
            </section>
          </>
        )}
      </div>

      {/* Moderate Product Review Modal */}
      {editingReview && (
        <div
          className="fixed inset-0 z-50 bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg w-full max-w-lg overflow-hidden">
            <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Moderate Product Review
              </h2>
              <button
                type="button"
                onClick={() => setEditingReview(null)}
                aria-label="Close modal"
                className="p-1 rounded hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveReview(e)} className="p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="font-body text-body-sm text-light-on-surface-variant">
                <strong className="text-light-on-surface">{editingReview.product_name}</strong> &bull; by{' '}
                {editingReview.customer_name}
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">Rating</span>
                <select
                  value={revRating}
                  onChange={(e) => setRevRating(Number(e.target.value))}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n} Star(s)</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">Review Comment</span>
                <textarea
                  rows={4}
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
                />
              </label>
              <div className="flex flex-wrap gap-gutter-md pt-1">
                <label className="inline-flex items-center gap-gutter-xs font-body text-body-sm">
                  <input
                    type="checkbox"
                    checked={revApproved}
                    onChange={(e) => setRevApproved(e.target.checked)}
                    className="w-4 h-4 rounded accent-light-primary"
                  />
                  <span>Approved (visible on storefront)</span>
                </label>
                <label className="inline-flex items-center gap-gutter-xs font-body text-body-sm">
                  <input
                    type="checkbox"
                    checked={revVerified}
                    onChange={(e) => setRevVerified(e.target.checked)}
                    className="w-4 h-4 rounded accent-light-primary"
                  />
                  <span>Verified Purchase</span>
                </label>
              </div>
              <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setEditingReview(null)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={revSaving}
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md disabled:opacity-50"
                >
                  {revSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reply to Customer Enquiry Modal */}
      {editingEnquiry && (
        <div
          className="fixed inset-0 z-50 bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg w-full max-w-xl overflow-hidden">
            <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  Reply to Customer Enquiry
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {editingEnquiry.name} ({editingEnquiry.email})
                  {editingEnquiry.phone ? ` • ${editingEnquiry.phone}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingEnquiry(null)}
                aria-label="Close modal"
                className="p-1 rounded hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveEnquiry(e)} className="p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-sm">
                <div className="font-body text-label-md text-light-on-surface">
                  {editingEnquiry.subject}
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1 whitespace-pre-wrap">
                  {editingEnquiry.message}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-xs">
                <span className="font-body text-label-sm text-light-on-surface-variant">Quick templates:</span>
                {CANNED_REPLIES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => setEnqReply(tpl.text)}
                    className="px-2 py-0.5 rounded-full border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-body text-label-sm"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">Status</span>
                <select
                  value={enqStatus}
                  onChange={(e) => setEnqStatus(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
                >
                  <option value="OPEN">OPEN</option>
                  <option value="REPLIED">REPLIED</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">Admin Reply</span>
                <textarea
                  rows={4}
                  value={enqReply}
                  onChange={(e) => setEnqReply(e.target.value)}
                  placeholder="Write your reply to the customer..."
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
                />
              </label>
              <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setEditingEnquiry(null)}
                  className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={enqSaving}
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md disabled:opacity-50"
                >
                  {enqSaving ? 'Saving...' : 'Save & Send Reply'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        open={deleteTarget !== null}
        title="Delete Entry?"
        description={
          deleteTarget?.kind === 'review'
            ? `Permanently delete this review by "${deleteTarget.item.customer_name}" for "${deleteTarget.item.product_name}"?`
            : deleteTarget?.kind === 'enquiry'
              ? `Permanently delete the enquiry "${deleteTarget.item.subject}" from "${deleteTarget.item.name}"?`
              : ''
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </AdminLayout>
  );
}
