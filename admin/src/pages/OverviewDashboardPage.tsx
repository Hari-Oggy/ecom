import { type FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../components/AdminLayout';
import { useDashboardStore } from '../store/useDashboardStore';
import type { DashboardEnquiry, KpiTone } from '../types/dashboard';

const CARD_ICONS: Record<string, string> = {
  captured_revenue_30d: 'payments',
  active_orders: 'shopping_cart_checkout',
  catalog_variants: 'inventory_2',
  moderation_queue: 'forum',
};

function toneTextClass(tone: KpiTone): string {
  switch (tone) {
    case 'positive':
      return 'text-light-success';
    case 'warning':
      return 'text-light-warning';
    case 'error':
      return 'text-light-error';
    default:
      return 'text-light-on-surface-variant';
  }
}

function orderStatusBadgeClass(status: string): string {
  switch (status.toUpperCase()) {
    case 'DELIVERED':
      return 'bg-light-success-container text-light-on-success-container';
    case 'SHIPPED':
    case 'IN_TRANSIT':
      return 'bg-light-secondary-container text-light-on-secondary-container';
    case 'CONFIRMED':
    case 'PROCESSING':
    case 'READY_TO_SHIP':
      return 'bg-light-warning-container text-light-on-warning-container';
    case 'CANCELLED':
    case 'REFUNDED':
      return 'bg-light-error-container text-light-on-error-container';
    default:
      return 'bg-light-surface-container-highest text-light-on-surface-variant';
  }
}

function paymentStatusBadgeClass(status: string): string {
  switch (status.toUpperCase()) {
    case 'CAPTURED':
    case 'PAID':
      return 'bg-light-success-container text-light-on-success-container';
    case 'FAILED':
      return 'bg-light-error-container text-light-on-error-container';
    case 'REFUNDED':
      return 'bg-light-secondary-container text-light-on-secondary-container';
    default:
      return 'bg-light-warning-container text-light-on-warning-container';
  }
}

function gatewayBarColor(index: number): string {
  if (index === 0) return 'bg-light-primary';
  if (index === 1) return 'bg-light-secondary';
  return 'bg-light-outline';
}

export function OverviewDashboardPage() {
  const {
    dashboard,
    loading,
    error,
    searchQuery,
    actionToast,
    clearToast,
    fetchDashboard,
    moderateReview,
    updateEnquiryStatus,
  } = useDashboardStore();

  const [replyEnquiry, setReplyEnquiry] = useState<DashboardEnquiry | null>(null);
  const [replyText, setReplyText] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    if (!actionToast) return;
    const t = window.setTimeout(() => clearToast(), 4000);
    return () => window.clearTimeout(t);
  }, [actionToast, clearToast]);

  const query = searchQuery.trim().toLowerCase();

  const filteredOrders =
    dashboard?.recent_orders.filter((o) => {
      if (!query) return true;
      return (
        o.order_number.toLowerCase().includes(query) ||
        o.customer_name.toLowerCase().includes(query) ||
        o.order_status.toLowerCase().includes(query) ||
        (o.gateway ?? '').toLowerCase().includes(query)
      );
    }) ?? [];

  const filteredVariants =
    dashboard?.stock_details.low_stock_variants.filter((v) => {
      if (!query) return true;
      return (
        v.product_name.toLowerCase().includes(query) ||
        v.sku.toLowerCase().includes(query)
      );
    }) ?? [];

  const filteredReviews =
    dashboard?.reviews.items.filter((r) => {
      if (!query) return true;
      return (
        r.product_name.toLowerCase().includes(query) ||
        r.customer_name.toLowerCase().includes(query) ||
        (r.comment ?? '').toLowerCase().includes(query)
      );
    }) ?? [];

  const filteredEnquiries =
    dashboard?.enquiries.items.filter((e) => {
      if (!query) return true;
      return (
        e.name.toLowerCase().includes(query) ||
        e.subject.toLowerCase().includes(query) ||
        e.message.toLowerCase().includes(query)
      );
    }) ?? [];

  const handleReviewAction = async (id: string, action: 'approve' | 'reject') => {
    setBusyId(id);
    await moderateReview(id, action);
    setBusyId(null);
  };

  const handleEnquiryClose = async (id: string) => {
    setBusyId(id);
    await updateEnquiryStatus(id, 'CLOSED');
    setBusyId(null);
  };

  const handleReplySubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!replyEnquiry || !replyText.trim()) return;
    setBusyId(replyEnquiry.id);
    const ok = await updateEnquiryStatus(replyEnquiry.id, 'REPLIED', replyText.trim());
    setBusyId(null);
    if (ok) {
      setReplyEnquiry(null);
      setReplyText('');
    }
  };

  return (
    <AdminLayout
      title="Overview Dashboard"
      subtitle="Live store pulse across orders, fabric inventory, payments, reviews, and customer enquiries"
      headerAction={
        <div className="flex items-center gap-gutter-xs">
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchDashboard()}
            aria-label="Refresh dashboard"
            className="inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low text-light-on-surface disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              refresh
            </span>
          </button>
          <Link
            to="/orders"
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              local_shipping
            </span>
            <span className="font-body text-label-md">Dispatch Queue</span>
          </Link>
        </div>
      }
    >
      <div className="flex flex-col gap-gutter-lg">
        {actionToast && (
          <div
            role={actionToast.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-md border px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm ${
              actionToast.kind === 'success'
                ? 'bg-light-success-container border-light-success/40 text-light-on-success-container'
                : 'bg-light-error-container border-light-error/40 text-light-on-error-container'
            }`}
          >
            <span className="font-body text-body-sm">{actionToast.text}</span>
            <button type="button" onClick={clearToast} aria-label="Dismiss notification">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-light-error bg-light-error-container text-light-on-error-container p-gutter-md flex items-center justify-between gap-gutter-md"
          >
            <span className="font-body text-body-md">{error}</span>
            <button
              type="button"
              onClick={() => void fetchDashboard()}
              className="px-gutter-md py-gutter-xs rounded bg-light-error text-light-on-error font-body text-label-md"
            >
              Retry
            </button>
          </div>
        )}

        {/* Top 4 Backend-Calculated KPI Cards */}
        <section
          aria-label="Key store metrics"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
        >
          {loading && !dashboard
            ? Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md h-28 animate-pulse"
                />
              ))
            : dashboard?.dashboard_cards.map((card) => (
                <article
                  key={card.key}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col justify-between gap-gutter-sm h-full"
                >
                  <header className="flex items-center justify-between gap-gutter-sm">
                    <h2 className="font-body text-label-md text-light-on-surface-variant">
                      {card.title}
                    </h2>
                    <span
                      className="material-symbols-outlined text-light-primary text-title-lg"
                      aria-hidden="true"
                    >
                      {CARD_ICONS[card.key] ?? 'analytics'}
                    </span>
                  </header>
                  <div>
                    <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                      {card.value}
                    </p>
                    <p className={`font-body text-body-sm mt-gutter-xs ${toneTextClass(card.tone)}`}>
                      {card.subtitle}
                    </p>
                  </div>
                </article>
              ))}
        </section>

        {/* Primary Split Grid: Recent Orders & Payments (8 cols) + Stock Details & Payment Gateways (4 cols) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
          {/* Left 8 cols */}
          <div className="xl:col-span-8 flex flex-col gap-gutter-lg">
            {/* Recent Orders */}
            <section className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    Recent Orders
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Live from orders, users, and payments
                  </p>
                </div>
                <Link to="/orders" className="font-body text-label-md text-light-primary hover:underline">
                  View all orders
                </Link>
              </div>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto w-full">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                        Order
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                        Customer
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                        Gateway
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                        Order Status
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant text-right">
                        Total (INR)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredOrders.length > 0 ? (
                      filteredOrders.map((ord) => (
                        <tr
                          key={ord.id}
                          className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                        >
                          <td className="px-gutter-md py-gutter-sm">
                            <div className="font-mono text-mono-md text-light-primary tabular-nums">
                              #{ord.order_number}
                            </div>
                            <div className="font-body text-body-sm text-light-on-surface-variant">
                              {new Date(ord.created_at).toLocaleString()}
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <div className="font-body text-body-md text-light-on-surface">
                              {ord.customer_name}
                            </div>
                            <div className="font-body text-body-sm text-light-on-surface-variant">
                              {[ord.shipping_city, ord.shipping_state].filter(Boolean).join(', ') || '—'} &bull;{' '}
                              {ord.item_count} item(s)
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <span
                              className={`font-mono text-mono-sm ${
                                ord.payment_status.toUpperCase() === 'FAILED'
                                  ? 'text-light-error'
                                  : 'text-light-on-surface'
                              }`}
                            >
                              {ord.gateway ?? ord.payment_status}
                              {ord.payment_method ? ` • ${ord.payment_method}` : ''}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <span
                              className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full font-body text-label-sm ${orderStatusBadgeClass(
                                ord.order_status,
                              )}`}
                            >
                              {ord.order_status}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm text-right">
                            <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                              {ord.total_display}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-gutter-md py-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant"
                        >
                          {loading ? 'Loading recent orders...' : 'No orders found in the database yet.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Recent Payments */}
            <section className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    Recent Payments
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {dashboard
                      ? `${dashboard.payments_summary.captured_count_30d} captured • ${dashboard.payments_summary.failed_count_30d} failed • ${dashboard.payments_summary.pending_count_30d} pending (30d)`
                      : 'Gateway capture audit'}
                  </p>
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {dashboard?.payments_summary.captured_amount_display ?? '₹0'} captured
                </span>
              </div>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-x-auto w-full">
                <table className="w-full text-left border-collapse min-w-[560px]">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                        Order
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                        Method
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                        Status
                      </th>
                      <th scope="col" className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant text-right">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {dashboard && dashboard.payments_summary.recent_payments.length > 0 ? (
                      dashboard.payments_summary.recent_payments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-light-surface-container-low transition-colors">
                          <td className="px-gutter-md py-gutter-sm">
                            <div className="font-mono text-mono-sm text-light-primary">
                              #{pay.order_number}
                            </div>
                            <div className="font-body text-body-sm text-light-on-surface-variant">
                              {pay.customer_name}
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <div className="font-mono text-mono-sm text-light-on-surface">
                              {pay.gateway} &bull; {pay.payment_method.toUpperCase()}
                            </div>
                            {pay.failure_reason && (
                              <div className="font-body text-body-sm text-light-error">
                                {pay.failure_reason}
                              </div>
                            )}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <span
                              className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full font-body text-label-sm ${paymentStatusBadgeClass(
                                pay.status,
                              )}`}
                            >
                              {pay.status}
                            </span>
                          </td>
                          <td className="px-gutter-md py-gutter-sm text-right font-mono text-mono-md tabular-nums">
                            {pay.amount_display}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant"
                        >
                          {loading ? 'Loading payments...' : 'No payment records found yet.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Right 4 cols: Stock Details + Payment Gateways */}
          <aside className="xl:col-span-4 flex flex-col gap-gutter-md">
            {/* Stock Details */}
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
              <header className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    Stock Details
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Threshold &le; {dashboard?.stock_details.low_stock_threshold ?? 5} units
                  </p>
                </div>
                <Link to="/products" className="font-body text-label-md text-light-primary hover:underline">
                  Restock
                </Link>
              </header>

              <div className="grid grid-cols-3 gap-gutter-xs text-center">
                <div className="rounded-md bg-light-success-container/60 p-gutter-xs">
                  <div className="font-mono text-title-md text-light-on-success-container tabular-nums">
                    {dashboard?.stock_details.in_stock_count ?? 0}
                  </div>
                  <div className="font-body text-body-sm text-light-on-success-container">In stock</div>
                </div>
                <div className="rounded-md bg-light-warning-container/70 p-gutter-xs">
                  <div className="font-mono text-title-md text-light-on-warning-container tabular-nums">
                    {dashboard?.stock_details.low_stock_count ?? 0}
                  </div>
                  <div className="font-body text-body-sm text-light-on-warning-container">Low stock</div>
                </div>
                <div className="rounded-md bg-light-error-container/70 p-gutter-xs">
                  <div className="font-mono text-title-md text-light-on-error-container tabular-nums">
                    {dashboard?.stock_details.out_of_stock_count ?? 0}
                  </div>
                  <div className="font-body text-body-sm text-light-on-error-container">Out</div>
                </div>
              </div>

              <div className="divide-y divide-light-outline-variant">
                {filteredVariants.length > 0 ? (
                  filteredVariants.map((variant) => (
                    <div
                      key={variant.id}
                      className="py-gutter-sm flex items-center justify-between gap-gutter-sm"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        {variant.product_image ? (
                          <img
                            src={variant.product_image}
                            alt={variant.product_name}
                            className="w-10 h-10 rounded-md object-cover shrink-0 border border-light-outline-variant"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-md bg-light-surface-container-low border border-light-outline-variant flex items-center justify-center shrink-0">
                            <span
                              className="material-symbols-outlined text-title-md text-light-on-surface-variant"
                              aria-hidden="true"
                            >
                              texture
                            </span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-body text-title-md text-light-on-surface truncate">
                            {variant.product_name}
                          </div>
                          <div className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                            {variant.sku}
                            {variant.cut_length_label ? ` • ${variant.cut_length_label}` : ''}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-gutter-sm py-0.5 rounded-full font-mono text-mono-sm tabular-nums shrink-0 ${
                          variant.severity === 'OUT_OF_STOCK' || variant.severity === 'CRITICAL'
                            ? 'bg-light-error-container text-light-on-error-container'
                            : 'bg-light-warning-container text-light-on-warning-container'
                        }`}
                      >
                        {variant.stock_quantity} left
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="py-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
                    {loading ? 'Loading inventory...' : 'No low-stock variants right now.'}
                  </p>
                )}
              </div>
            </article>

            {/* Payment Gateways */}
            <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
              <header className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Payment Gateways
                </h2>
                <span className="font-body text-body-sm text-light-on-surface-variant">Last 30d</span>
              </header>
              {dashboard && dashboard.payments_summary.gateways.length > 0 ? (
                <div className="flex flex-col gap-gutter-sm">
                  {dashboard.payments_summary.gateways.map((gw, idx) => (
                    <div key={gw.gateway} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-body text-body-md text-light-on-surface">
                          {gw.label} ({gw.count})
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                          {gw.share_percentage.toFixed(1)}% &bull; {gw.captured_amount_display}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                        <div
                          className={`h-full rounded-full ${gatewayBarColor(idx)}`}
                          style={{ width: `${Math.min(100, Math.max(0, gw.share_percentage))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                  {loading ? 'Calculating gateway share...' : 'No payment activity in the last 30 days.'}
                </p>
              )}
            </article>
          </aside>
        </div>

        {/* Bottom Row: Reviews Moderation & Customer Enquiries */}
        <section
          id="reviews-enquiries"
          className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-stretch"
        >
          {/* Reviews */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Reviews Moderation
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {dashboard
                    ? `${dashboard.reviews.pending_count} pending • ${dashboard.reviews.approved_count} approved`
                    : 'Customer product reviews'}
                </p>
              </div>
              <Link to="/reviews" className="font-body text-label-md text-light-primary hover:underline">
                View all
              </Link>
            </header>

            {filteredReviews.length > 0 ? (
              <div className="flex flex-col gap-gutter-sm">
                {filteredReviews.slice(0, 3).map((rev) => (
                  <div
                    key={rev.id}
                    className="bg-light-surface-container-low rounded-md p-gutter-md flex flex-col gap-gutter-xs"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-body text-title-md text-light-on-surface">
                        {rev.customer_name} &bull; {rev.product_name}
                      </span>
                      <span className="font-mono text-mono-sm text-light-primary shrink-0">
                        {rev.rating} / 5 &#9733;
                      </span>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface">
                      {rev.comment || 'No written comment.'}
                    </p>
                    <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
                      <span
                        className={`px-gutter-sm py-0.5 rounded-full font-body text-label-sm ${
                          rev.is_verified_purchase
                            ? 'bg-light-success-container text-light-on-success-container'
                            : 'bg-light-surface-container-highest text-light-on-surface-variant'
                        }`}
                      >
                        {rev.is_verified_purchase ? 'Verified Buyer' : 'Unverified'}
                      </span>
                      {!rev.is_approved ? (
                        <div className="flex items-center gap-gutter-xs">
                          <button
                            type="button"
                            disabled={busyId === rev.id}
                            onClick={() => void handleReviewAction(rev.id, 'reject')}
                            className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-body text-label-md disabled:opacity-60"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={busyId === rev.id}
                            onClick={() => void handleReviewAction(rev.id, 'approve')}
                            className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md disabled:opacity-60"
                          >
                            Approve Review
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-mono-sm text-light-success">Approved</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-light-surface-container-low rounded-md p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                {loading ? 'Loading reviews...' : 'No reviews waiting for moderation.'}
              </div>
            )}
          </article>

          {/* Enquiries */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Customer Enquiries
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {dashboard
                    ? `${dashboard.enquiries.open_count} open • ${dashboard.enquiries.replied_count} replied • ${dashboard.enquiries.closed_count} closed`
                    : 'Bulk & fabric questions'}
                </p>
              </div>
              <Link to="/reviews" className="font-body text-label-md text-light-primary hover:underline">
                View all
              </Link>
            </header>

            {filteredEnquiries.length > 0 ? (
              <div className="flex flex-col gap-gutter-sm">
                {filteredEnquiries.slice(0, 3).map((enq) => (
                  <div
                    key={enq.id}
                    className="bg-light-surface-container-low rounded-md p-gutter-md flex flex-col gap-gutter-xs"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-body text-title-md text-light-on-surface truncate">
                        {enq.name} &bull; {enq.subject}
                      </span>
                      <span className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm shrink-0">
                        {enq.enquiry_type}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface line-clamp-2">
                      {enq.message}
                    </p>
                    <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        {enq.status} &bull; {new Date(enq.created_at).toLocaleDateString()}
                      </span>
                      {enq.status.toUpperCase() === 'OPEN' && (
                        <div className="flex items-center gap-gutter-xs">
                          <button
                            type="button"
                            disabled={busyId === enq.id}
                            onClick={() => void handleEnquiryClose(enq.id)}
                            className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-body text-label-md disabled:opacity-60"
                          >
                            Close
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyEnquiry(enq);
                              setReplyText('');
                            }}
                            className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md"
                          >
                            Reply to Enquiry
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-light-surface-container-low rounded-md p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                {loading ? 'Loading enquiries...' : 'No open customer enquiries right now.'}
              </div>
            )}
          </article>
        </section>
      </div>

      {/* Quick Reply to Enquiry Modal */}
      {replyEnquiry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/40 p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reply-enquiry-title"
        >
          <form
            method="post"
            onSubmit={handleReplySubmit}
            className="w-full max-w-lg bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden"
          >
            <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
              <div>
                <h2 id="reply-enquiry-title" className="font-headline text-title-lg text-light-on-surface">
                  Reply to Enquiry
                </h2>
                <p className="font-mono text-mono-sm text-light-on-surface-variant">
                  {replyEnquiry.name} ({replyEnquiry.email})
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setReplyEnquiry(null)}
                className="p-1 rounded hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <div className="p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="rounded-md bg-light-surface-container-low p-gutter-sm font-body text-body-sm text-light-on-surface">
                <div className="font-bold">{replyEnquiry.subject}</div>
                <p className="mt-1">{replyEnquiry.message}</p>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-md text-light-on-surface">Admin Reply</span>
                <textarea
                  rows={4}
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write your response regarding pricing, fabric width, or availability..."
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-sm font-body text-body-md"
                />
              </label>
            </div>
            <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setReplyEnquiry(null)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === replyEnquiry.id}
                className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary disabled:opacity-60 font-body text-label-md"
              >
                {busyId === replyEnquiry.id ? 'Saving...' : 'Send & Mark Replied'}
              </button>
            </footer>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
