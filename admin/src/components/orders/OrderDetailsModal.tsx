import { type FormEvent, useRef, useState } from 'react';
import { adminOrdersApi } from '../../api/adminOrders';
import type { OrderDetail, OrderModalTab } from '../../types/orders';

const TABS: { key: OrderModalTab; label: string }[] = [
  { key: 'summary', label: 'Summary & Timeline' },
  { key: 'payment', label: 'Payment Audit' },
  { key: 'delivery', label: 'Delivery & Tracking' },
  { key: 'items', label: 'Line Items' },
  { key: 'shipping', label: 'Customer & Shipping' },
  { key: 'invoice', label: 'Invoice & Breakdown' },
];

function badgeClass(status: string): string {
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

interface OrderDetailsModalProps {
  order: OrderDetail | null;
  loading: boolean;
  activeTab: OrderModalTab;
  onTabChange: (tab: OrderModalTab) => void;
  onClose: () => void;
  onOpenDispatch: (order: OrderDetail) => void;
  onUpdated: (order: OrderDetail, message: string) => void;
}

export function OrderDetailsModal({
  order,
  loading,
  activeTab,
  onTabChange,
  onClose,
  onOpenDispatch,
  onUpdated,
}: OrderDetailsModalProps) {
  const [utrInput, setUtrInput] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [failureReason, setFailureReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const lockRef = useRef(false);

  if (!order && !loading) return null;

  const latestPayment = order?.payments[0] ?? null;
  const addr = order?.shipping_address ?? {};

  const handleVerifyPayment = async (action: 'verify' | 'reject', e?: FormEvent) => {
    e?.preventDefault();
    if (!order || !latestPayment || lockRef.current) return;
    lockRef.current = true;
    setBusy(true);
    setErrMsg(null);

    const fd = new FormData();
    fd.append('action', action);
    fd.append('payment_id', latestPayment.id);
    if (utrInput.trim()) fd.append('payment_reference', utrInput.trim());
    if (failureReason.trim()) fd.append('failure_reason', failureReason.trim());
    if (proofFile) fd.append('payment_proof', proofFile);

    const res = await adminOrdersApi.verifyPayment(order.id, fd);
    setBusy(false);
    lockRef.current = false;

    if (res.ok && res.data) {
      setUtrInput('');
      setFailureReason('');
      setProofFile(null);
      onUpdated(res.data.data, res.data.message);
    } else {
      setErrMsg(res.error?.message ?? 'Could not update payment status.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="odm-title"
    >
      <div className="w-full max-w-4xl max-h-[90vh] bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden flex flex-col shadow-xl">
        {/* Header */}
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-low">
          <div className="flex flex-wrap items-center gap-gutter-sm min-w-0">
            <span id="odm-title" className="font-mono text-headline-md text-light-primary tabular-nums">
              #{order?.order_number ?? '…'}
            </span>
            {order && (
              <>
                <span className="text-light-outline-variant">&bull;</span>
                <h2 className="font-headline text-headline-md text-light-on-surface truncate">
                  {order.customer_name}
                </h2>
                <span className={`px-2 py-0.5 rounded-full font-body text-label-sm ${badgeClass(order.order_status)}`}>
                  {order.order_status}
                </span>
                <span className={`px-2 py-0.5 rounded-full font-body text-label-sm ${badgeClass(order.payment_status)}`}>
                  {order.payment_status}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-gutter-xs">
            {order && (
              <button
                type="button"
                onClick={() => onOpenDispatch(order)}
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm hover:bg-light-surface-container"
              >
                Update Tracking
              </button>
            )}
            <button
              type="button"
              aria-label="Close order details modal"
              onClick={onClose}
              className="p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </header>

        {/* 6-Tab Bar */}
        <nav
          className="px-gutter-lg pt-gutter-sm border-b border-light-outline-variant flex items-center gap-gutter-md overflow-x-auto bg-light-surface-container-lowest"
          role="tablist"
          aria-label="Order detail sections"
        >
          {TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setErrMsg(null);
                  onTabChange(t.key);
                }}
                className={`pb-gutter-sm px-1 border-b-2 whitespace-nowrap font-body text-label-md transition-colors ${
                  active
                    ? 'border-light-primary text-light-primary'
                    : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-gutter-lg">
          {loading && !order ? (
            <div className="py-gutter-xl text-center font-mono text-mono-sm text-light-on-surface-variant">
              Loading order details...
            </div>
          ) : (
            order && (
              <>
                {errMsg && (
                  <div
                    role="alert"
                    className="mb-gutter-md rounded-md border border-light-error bg-light-error-container text-light-on-error-container p-gutter-sm font-body text-body-sm"
                  >
                    {errMsg}
                  </div>
                )}

                {activeTab === 'summary' && (
                  <div className="flex flex-col gap-gutter-md">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
                      {order.timeline.map((step) => (
                        <div
                          key={step.key}
                          className={`rounded-md border p-gutter-sm ${
                            step.completed
                              ? 'border-light-primary bg-light-surface-container-low'
                              : 'border-dashed border-light-outline bg-light-surface-container-lowest'
                          }`}
                        >
                          <div className="font-mono text-mono-sm text-light-primary">{step.label}</div>
                          <div className="font-body text-body-sm text-light-on-surface mt-1">
                            {step.detail}
                          </div>
                          <div className="font-mono text-[11px] text-light-on-surface-variant mt-1">
                            {step.timestamp ? new Date(step.timestamp).toLocaleString() : 'Pending'}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                      <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
                        <div className="font-mono text-mono-sm text-light-secondary uppercase">
                          Shipping Address
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface mt-1">
                          {[
                            String(addr.address_line1 ?? ''),
                            String(addr.address_line2 ?? ''),
                            String(addr.city ?? ''),
                            String(addr.state ?? ''),
                            String(addr.pincode ?? ''),
                          ]
                            .filter(Boolean)
                            .join(', ') || 'No address recorded.'}
                        </p>
                      </div>
                      <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
                        <div className="font-mono text-mono-sm text-light-secondary uppercase">
                          Customer Notes
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface mt-1">
                          {order.customer_notes || 'No customer notes.'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'payment' && (
                  <div className="flex flex-col gap-gutter-md">
                    {latestPayment ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md font-mono text-mono-sm">
                          <div>
                            <span className="text-light-on-surface-variant">gateway:</span>{' '}
                            {latestPayment.gateway}
                          </div>
                          <div>
                            <span className="text-light-on-surface-variant">method:</span>{' '}
                            {latestPayment.payment_method.toUpperCase()}
                          </div>
                          <div>
                            <span className="text-light-on-surface-variant">status:</span>{' '}
                            {latestPayment.status}
                          </div>
                          <div>
                            <span className="text-light-on-surface-variant">UTR / ref:</span>{' '}
                            {latestPayment.payment_reference ?? '—'}
                          </div>
                          <div>
                            <span className="text-light-on-surface-variant">amount:</span>{' '}
                            {latestPayment.amount_display}
                          </div>
                          <div>
                            <span className="text-light-on-surface-variant">verified_by:</span>{' '}
                            {latestPayment.verified_by_name ?? '—'}
                          </div>
                        </div>

                        {latestPayment.payment_proof_url && (
                          <div className="rounded-md border border-light-outline-variant p-gutter-sm">
                            <div className="font-mono text-mono-sm text-light-secondary mb-2">
                              Uploaded Payment Proof
                            </div>
                            <a
                              href={latestPayment.payment_proof_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-block"
                            >
                              <img
                                src={latestPayment.payment_proof_url}
                                alt="Payment receipt proof"
                                className="max-h-48 rounded border border-light-outline-variant object-contain"
                              />
                            </a>
                          </div>
                        )}

                        {latestPayment.status.toUpperCase() !== 'CAPTURED' && (
                          <form
                            method="post"
                            onSubmit={(e) => void handleVerifyPayment('verify', e)}
                            className="rounded-md border border-dashed border-light-warning bg-light-warning-container/25 p-gutter-md flex flex-col gap-gutter-sm"
                          >
                            <div className="font-body text-label-md text-light-on-surface">
                              Manual UPI / NEFT Verification (race-safe row lock)
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                              <input
                                type="text"
                                placeholder="UTR / Transaction reference"
                                value={utrInput}
                                onChange={(e) => setUtrInput(e.target.value)}
                                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                              />
                              <input
                                type="file"
                                accept="image/*"
                                aria-label="Upload payment proof"
                                onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                                className="block w-full text-body-sm font-mono file:mr-2 file:py-1 file:px-2 file:rounded file:border file:border-light-outline-variant file:bg-light-surface-container-lowest"
                              />
                            </div>
                            <input
                              type="text"
                              placeholder="Failure reason (only if rejecting)"
                              value={failureReason}
                              onChange={(e) => setFailureReason(e.target.value)}
                              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
                            />
                            <div className="flex flex-wrap justify-end gap-gutter-sm">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleVerifyPayment('reject')}
                                className="px-gutter-md py-gutter-xs rounded border border-light-error text-light-error bg-light-surface-container-lowest font-body text-label-sm disabled:opacity-50"
                              >
                                Reject Payment
                              </button>
                              <button
                                type="submit"
                                disabled={busy}
                                className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-sm disabled:opacity-50"
                              >
                                {busy ? 'Verifying...' : 'Verify & Mark Manually Paid'}
                              </button>
                            </div>
                          </form>
                        )}

                        {latestPayment.raw_webhook_payload && (
                          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm">
                            <div className="font-mono text-mono-sm text-light-secondary mb-1">
                              raw_webhook_payload
                            </div>
                            <pre className="text-[12px] font-mono overflow-x-auto max-h-48 text-light-on-surface">
                              {JSON.stringify(latestPayment.raw_webhook_payload, null, 2)}
                            </pre>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        No payment records found for this order.
                      </p>
                    )}
                  </div>
                )}

                {activeTab === 'delivery' && (
                  <div className="flex flex-col gap-gutter-md">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                      <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
                        <div className="font-mono text-mono-sm text-light-on-surface-variant">
                          courier_name
                        </div>
                        <div className="font-body text-title-md text-light-on-surface mt-1">
                          {order.courier_name ?? 'Not assigned yet'}
                        </div>
                      </div>
                      <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
                        <div className="font-mono text-mono-sm text-light-on-surface-variant">
                          tracking_number
                        </div>
                        <div className="font-mono text-title-md text-light-primary mt-1">
                          {order.tracking_number ?? '—'}
                        </div>
                      </div>
                    </div>

                    {order.tracking_url && (
                      <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                        <div className="min-w-0 flex-1">
                          <div className="font-mono text-mono-sm text-light-on-surface-variant">
                            Official Tracking Link
                          </div>
                          <div className="font-mono text-mono-sm text-light-primary truncate">
                            {order.tracking_url}
                          </div>
                        </div>
                        <a
                          href={order.tracking_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-sm shrink-0"
                        >
                          Track Consignment &rarr;
                        </a>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onOpenDispatch(order)}
                        className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md"
                      >
                        Assign / Update India Post or Courier
                      </button>
                    </div>
                  </div>
                )}

                {activeTab === 'items' && (
                  <div className="divide-y divide-light-outline-variant rounded-md border border-light-outline-variant overflow-hidden">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="p-gutter-sm flex items-center justify-between gap-gutter-md bg-light-surface-container-lowest"
                      >
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          {item.product_image_snapshot && (
                            <img
                              src={item.product_image_snapshot}
                              alt={item.product_name_snapshot}
                              className="w-11 h-11 rounded object-cover border border-light-outline-variant shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="font-body text-label-md text-light-on-surface truncate">
                              {item.product_name_snapshot}
                            </div>
                            <div className="font-mono text-mono-sm text-light-on-surface-variant">
                              {item.unit_price_display} &times; {item.quantity}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-mono-md text-light-on-surface tabular-nums shrink-0">
                          {item.total_price_display}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'shipping' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-1 font-body text-body-sm">
                      <div className="font-mono text-mono-sm text-light-secondary uppercase">Customer</div>
                      <div className="font-bold text-light-on-surface">{order.customer_name}</div>
                      <div className="font-mono text-mono-sm">{order.customer_email}</div>
                      <div className="font-mono text-mono-sm">{order.customer_phone ?? 'No phone'}</div>
                    </div>
                    <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-1 font-body text-body-sm">
                      <div className="font-mono text-mono-sm text-light-secondary uppercase">
                        Shipping Address
                      </div>
                      <div className="text-light-on-surface">
                        {String(addr.address_line1 ?? '—')}
                      </div>
                      {Boolean(addr.address_line2) && <div>{String(addr.address_line2)}</div>}
                      <div className="font-mono text-mono-sm">
                        {[String(addr.city ?? ''), String(addr.state ?? ''), String(addr.pincode ?? '')]
                          .filter(Boolean)
                          .join(', ') || '—'}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'invoice' && (
                  <div className="max-w-md ml-auto rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs font-mono text-mono-sm">
                    <div className="flex justify-between">
                      <span className="text-light-on-surface-variant">Subtotal</span>
                      <span className="tabular-nums">{order.subtotal_display}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-light-on-surface-variant">Shipping Fee</span>
                      <span className="tabular-nums">{order.shipping_fee_display}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-light-on-surface-variant">Discount</span>
                      <span className="tabular-nums">-{order.discount_amount_display}</span>
                    </div>
                    <div className="flex justify-between pt-2 mt-1 border-t border-light-outline-variant font-bold text-light-primary text-title-md">
                      <span>Total (INR)</span>
                      <span className="tabular-nums">{order.total_display}</span>
                    </div>
                  </div>
                )}
              </>
            )
          )}
        </div>

        <footer className="px-gutter-lg py-gutter-sm bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-between">
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            Click any column in the Orders table to jump straight to its tab
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md"
          >
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
