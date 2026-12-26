import { useEffect, useState } from 'react';
import { adminOrdersApi } from '../api/adminOrders';
import { AdminLayout } from '../components/AdminLayout';
import { PaginationBar } from '../components/catalog/PaginationBar';
import { DispatchTrackingModal } from '../components/orders/DispatchTrackingModal';
import { ManualOrderModal } from '../components/orders/ManualOrderModal';
import { OrderDetailsModal } from '../components/orders/OrderDetailsModal';
import { useOrdersStore } from '../store/useOrdersStore';
import type { OrderDetail, OrderModalTab } from '../types/orders';

const STATUS_CHIPS = ['ALL', 'PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;

const KPI_ICONS: Record<string, string> = {
  total: 'receipt_long',
  upi: 'qr_code_2',
  manual: 'verified_user',
  transit: 'local_shipping',
  alerts: 'error_outline',
};

function statusBadgeClass(status: string): string {
  const s = status.toUpperCase();
  if (s === 'DELIVERED' || s === 'CAPTURED' || s === 'PAID') {
    return 'bg-light-success-container text-light-on-success-container';
  }
  if (s === 'SHIPPED' || s === 'IN_TRANSIT') {
    return 'bg-light-secondary-container text-light-on-secondary-container';
  }
  if (s === 'FAILED' || s === 'CANCELLED' || s === 'REFUNDED') {
    return 'bg-light-error-container text-light-on-error-container';
  }
  return 'bg-light-warning-container text-light-on-warning-container';
}

export function OrdersPaymentsPage() {
  const {
    kpiCards,
    orders,
    pagination,
    loading,
    toast,
    search,
    statusFilter,
    paymentFilter,
    carrierFilter,
    activeKpiKey,
    activeOrder,
    detailLoading,
    detailTab,
    customers,
    products,
    setToast,
    setSearch,
    setDetailTab,
    setActiveOrder,
    setFilters,
    clearFilters,
    fetchOrders,
    openOrderModal,
    fetchLookups,
  } = useOrdersStore();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [manualOpen, setManualOpen] = useState(false);
  const [dispatchOrder, setDispatchOrder] = useState<OrderDetail | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    void fetchOrders();
    void fetchLookups();
  }, [fetchOrders, fetchLookups]);

  useEffect(() => {
    const t = window.setTimeout(() => void fetchOrders({ page: 1 }), 250);
    return () => window.clearTimeout(t);
  }, [search, fetchOrders]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast, setToast]);

  const handleKpiClick = (filterKey: string) => {
    if (filterKey === 'UPI') {
      setFilters({ activeKpiKey: filterKey, statusFilter: 'ALL', paymentFilter: 'UPI', carrierFilter: 'ALL' });
    } else if (filterKey === 'MANUAL') {
      setFilters({ activeKpiKey: filterKey, statusFilter: 'ALL', paymentFilter: 'MANUAL_VERIFY', carrierFilter: 'ALL' });
    } else if (filterKey === 'TRANSIT') {
      setFilters({ activeKpiKey: filterKey, statusFilter: 'SHIPPED', paymentFilter: 'ALL', carrierFilter: 'ALL' });
    } else if (filterKey === 'ALERTS') {
      setFilters({ activeKpiKey: filterKey, statusFilter: 'ALL', paymentFilter: 'FAILED', carrierFilter: 'ALL' });
    } else {
      setFilters({ activeKpiKey: 'ALL', statusFilter: 'ALL', paymentFilter: 'ALL', carrierFilter: 'ALL' });
    }
  };

  const allSelected = orders.length > 0 && orders.every((o) => selectedIds.includes(o.id));
  const toggleAll = () => setSelectedIds(allSelected ? [] : orders.map((o) => o.id));
  const toggleOne = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const handleBulkDispatch = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    const res = await adminOrdersApi.bulkUpdateStatus(selectedIds, 'SHIPPED');
    setBulkBusy(false);
    if (res.ok && res.data) {
      setToast({
        kind: res.data.skipped.length > 0 ? 'error' : 'success',
        text: res.data.message,
      });
      setSelectedIds([]);
      void fetchOrders();
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Bulk dispatch failed.' });
    }
  };

  const exportUrl = adminOrdersApi.exportCsvUrl({
    search,
    status: statusFilter,
    payment_filter: paymentFilter,
    carrier: carrierFilter,
  });

  const cellOpen = (id: string, tab: OrderModalTab) => () => {
    void openOrderModal(id, tab);
  };

  return (
    <AdminLayout
      title="Orders & Payments"
      subtitle="Manage UPI, Manual UTR, COD settlements, and India Post / Delhivery / BlueDart tracking"
      showSearch={false}
      headerAction={
        <div className="flex items-center gap-gutter-xs shrink-0">
          <button
            type="button"
            onClick={() => {
              void fetchLookups();
              setManualOpen(true);
            }}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md shrink-0 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>Record Manual Payment</span>
          </button>
          <a
            href={exportUrl}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low font-body text-label-md shrink-0 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">
              download
            </span>
            <span>Export Manifest</span>
          </a>
        </div>
      }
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
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        {/* 5 Clickable Backend KPI Cards */}
        <section
          aria-label="Order and payment summary"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-gutter-sm"
        >
          {kpiCards.map((card) => {
            const selected = activeKpiKey === card.filter_key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => handleKpiClick(card.filter_key)}
                className={`text-left bg-light-surface-container-lowest border rounded-lg p-gutter-sm flex flex-col gap-gutter-xs hover:bg-light-surface-container-low transition-colors ${
                  selected ? 'border-light-primary' : 'border-light-outline-variant'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    {card.title}
                  </span>
                  <span
                    className={`material-symbols-outlined text-title-md ${
                      card.tone === 'error'
                        ? 'text-light-error'
                        : card.tone === 'warning'
                          ? 'text-light-warning'
                          : card.tone === 'positive'
                            ? 'text-light-success'
                            : 'text-light-primary'
                    }`}
                    aria-hidden="true"
                  >
                    {KPI_ICONS[card.key] ?? 'receipt_long'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-gutter-xs">
                  <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                    {card.primary_value}
                  </span>
                  <span
                    className={`font-mono text-mono-sm tabular-nums truncate ${
                      card.tone === 'error'
                        ? 'text-light-error'
                        : card.tone === 'warning'
                          ? 'text-light-warning'
                          : card.tone === 'positive'
                            ? 'text-light-success'
                            : 'text-light-on-surface-variant'
                    }`}
                  >
                    {card.secondary_value}
                  </span>
                </div>
              </button>
            );
          })}
        </section>

        {/* Filter Toolbar */}
        <section className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Order status filters">
            {STATUS_CHIPS.map((st) => {
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilters({ statusFilter: st })}
                  className={`px-gutter-sm py-gutter-xs rounded-full font-body text-label-sm border transition-colors ${
                    active
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <label className="relative flex items-center w-56">
              <span
                aria-hidden="true"
                className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-md pointer-events-none"
              >
                search
              </span>
              <input
                id="orderSearchInput"
                name="order_search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search #LF, UTR, India Post..."
                className="w-full rounded-full border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-xs font-body text-body-sm"
              />
            </label>

            <select
              id="orderPaymentFilter"
              name="payment_filter"
              aria-label="Filter by payment source"
              value={paymentFilter}
              onChange={(e) => setFilters({ paymentFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">All Payments</option>
              <option value="UPI">UPI (Razorpay / Cashfree)</option>
              <option value="MANUAL_PAID">Manual Paid (Verified)</option>
              <option value="MANUAL_VERIFY">Awaiting Verification</option>
              <option value="COD">Cash on Delivery (COD)</option>
              <option value="CARD_NB">Card / Netbanking</option>
              <option value="FAILED">Failed Payments</option>
            </select>

            <select
              id="orderCarrierFilter"
              name="carrier_filter"
              aria-label="Filter by carrier"
              value={carrierFilter}
              onChange={(e) => setFilters({ carrierFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">All Carriers</option>
              <option value="INDIA_POST">India Post</option>
              <option value="DELHIVERY">Delhivery</option>
              <option value="BLUEDART">BlueDart</option>
              <option value="DTDC">DTDC</option>
              <option value="UNASSIGNED">Awaiting Dispatch</option>
            </select>

            <button
              type="button"
              onClick={clearFilters}
              className="font-body text-label-sm text-light-primary hover:underline"
            >
              Clear Filters
            </button>
          </div>
        </section>

        {/* Bulk Actions */}
        {selectedIds.length > 0 && (
          <div className="rounded-md border border-light-primary bg-light-surface-container-low px-gutter-md py-gutter-xs flex items-center justify-between gap-gutter-md">
            <span className="font-body text-label-md text-light-primary">
              {selectedIds.length} order(s) selected
            </span>
            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkDispatch()}
                className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-sm disabled:opacity-50"
              >
                {bulkBusy ? 'Updating...' : 'Mark Dispatched'}
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Click-cell Legend */}
        <div className="flex flex-wrap items-center justify-between px-gutter-xs gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs font-body text-body-sm text-light-on-surface-variant">
            <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
              touch_app
            </span>
            <span>
              Click any table cell to jump directly to that section in the{' '}
              <strong className="text-light-on-surface">6-tab Order Details</strong> modal.
            </span>
          </div>
        </div>

        {/* 9-Column Operations Table */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[980px]">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="w-10 pl-gutter-md pr-gutter-xs py-gutter-sm">
                    <input
                      type="checkbox"
                      aria-label="Select all orders"
                      checked={allSelected}
                      onChange={toggleAll}
                      className="w-4 h-4 rounded accent-light-primary"
                    />
                  </th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                    Order &amp; Date
                  </th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                    Customer &amp; City
                  </th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                    Items
                  </th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                    Payment &amp; Source
                  </th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                    Delivery &amp; Carrier
                  </th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                    Status
                  </th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant text-right">
                    Total (INR)
                  </th>
                  <th className="pl-gutter-xs pr-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant text-right">
                    Open
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {orders.length > 0 ? (
                  orders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-light-surface-container-low/60">
                      <td className="pl-gutter-md pr-gutter-xs py-gutter-sm">
                        <input
                          type="checkbox"
                          aria-label={`Select order ${ord.order_number}`}
                          checked={selectedIds.includes(ord.id)}
                          onChange={() => toggleOne(ord.id)}
                          className="w-4 h-4 rounded accent-light-primary"
                        />
                      </td>
                      <td
                        onClick={cellOpen(ord.id, 'summary')}
                        className="px-gutter-xs py-gutter-sm cursor-pointer hover:underline"
                      >
                        <div className="font-mono text-mono-sm text-light-primary">
                          #{ord.order_number}
                        </div>
                        <div className="font-body text-body-sm text-light-on-surface-variant">
                          {new Date(ord.created_at).toLocaleDateString()}
                        </div>
                      </td>
                      <td
                        onClick={cellOpen(ord.id, 'shipping')}
                        className="px-gutter-xs py-gutter-sm cursor-pointer"
                      >
                        <div className="font-body text-label-md text-light-on-surface">
                          {ord.customer_name}
                        </div>
                        <div className="font-body text-body-sm text-light-on-surface-variant">
                          {[ord.shipping_city, ord.shipping_state].filter(Boolean).join(', ') || '—'}
                        </div>
                      </td>
                      <td
                        onClick={cellOpen(ord.id, 'items')}
                        className="px-gutter-xs py-gutter-sm cursor-pointer"
                      >
                        <div className="font-body text-body-sm text-light-on-surface truncate max-w-[160px]">
                          {ord.first_item_name ?? '—'}
                        </div>
                        <div className="font-mono text-mono-sm text-light-on-surface-variant">
                          {ord.item_count} unit(s)
                        </div>
                      </td>
                      <td
                        onClick={cellOpen(ord.id, 'payment')}
                        className="px-gutter-xs py-gutter-sm cursor-pointer"
                      >
                        <div className="font-mono text-mono-sm text-light-on-surface">
                          {ord.gateway ?? '—'} &bull; {ord.payment_method ?? '—'}
                        </div>
                        <span
                          className={`inline-flex px-1.5 py-0.5 rounded-full font-mono text-[11px] ${statusBadgeClass(
                            ord.latest_payment_status ?? ord.payment_status,
                          )}`}
                        >
                          {ord.latest_payment_status ?? ord.payment_status}
                        </span>
                      </td>
                      <td
                        onClick={cellOpen(ord.id, 'delivery')}
                        className="px-gutter-xs py-gutter-sm cursor-pointer"
                      >
                        <div className="font-body text-body-sm text-light-on-surface">
                          {ord.courier_name ?? 'Awaiting dispatch'}
                        </div>
                        {ord.tracking_number && (
                          <div className="font-mono text-mono-sm text-light-primary">
                            {ord.tracking_number}
                          </div>
                        )}
                      </td>
                      <td
                        onClick={cellOpen(ord.id, 'summary')}
                        className="px-gutter-xs py-gutter-sm cursor-pointer"
                      >
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full font-body text-label-sm ${statusBadgeClass(
                            ord.order_status,
                          )}`}
                        >
                          {ord.order_status}
                        </span>
                      </td>
                      <td
                        onClick={cellOpen(ord.id, 'invoice')}
                        className="px-gutter-xs py-gutter-sm text-right cursor-pointer font-mono text-mono-sm tabular-nums text-light-on-surface"
                      >
                        {ord.total_display}
                      </td>
                      <td className="pl-gutter-xs pr-gutter-md py-gutter-sm text-right">
                        <button
                          type="button"
                          onClick={cellOpen(ord.id, 'summary')}
                          aria-label={`Open order ${ord.order_number}`}
                          className="p-1 rounded hover:bg-light-surface-container text-light-primary"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            open_in_new
                          </span>
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-gutter-md py-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant"
                    >
                      {loading
                        ? 'Loading orders...'
                        : 'No orders found yet. Orders placed by customers or recorded manually appear here.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            pagination={pagination}
            itemLabel="orders"
            onPageChange={(page) => void fetchOrders({ page })}
            onLimitChange={(limit) => void fetchOrders({ page: 1, limit })}
          />
        </section>
      </div>

      {/* 6-Tab Order Details Modal */}
      <OrderDetailsModal
        order={activeOrder}
        loading={detailLoading}
        activeTab={detailTab}
        onTabChange={setDetailTab}
        onClose={() => setActiveOrder(null)}
        onOpenDispatch={(ord) => setDispatchOrder(ord)}
        onUpdated={(updated, msg) => {
          setActiveOrder(updated);
          setToast({ kind: 'success', text: msg });
          void fetchOrders();
        }}
      />

      {/* Dispatch & India Post Tracking Modal */}
      <DispatchTrackingModal
        open={dispatchOrder !== null}
        order={dispatchOrder}
        onClose={() => setDispatchOrder(null)}
        onUpdated={(updated, msg) => {
          setActiveOrder(updated);
          setToast({ kind: 'success', text: msg });
          void fetchOrders();
        }}
      />

      {/* Manual Order / Payment Creation Modal */}
      <ManualOrderModal
        open={manualOpen}
        customers={customers}
        products={products}
        onClose={() => setManualOpen(false)}
        onSaved={(saved, msg) => {
          setToast({ kind: 'success', text: msg });
          setActiveOrder(saved);
          setDetailTab('payment');
          void fetchOrders();
        }}
      />
    </AdminLayout>
  );
}
