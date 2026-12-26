import { useEffect, useRef, useState } from 'react';
import { adminOrdersApi } from '../../api/adminOrders';
import type { OrderDetail } from '../../types/orders';

export const CARRIER_PRESETS = [
  {
    key: 'speedpost',
    label: 'India Post (Speed Post)',
    hint: 'Speed Post: EE + 9 digits + IN',
    urlTemplate: (n: string) =>
      `https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx?id=${encodeURIComponent(n)}`,
  },
  {
    key: 'registered',
    label: 'India Post (Registered Parcel)',
    hint: 'Registered Post: RD + 9 digits + IN',
    urlTemplate: (n: string) =>
      `https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx?id=${encodeURIComponent(n)}`,
  },
  {
    key: 'delhivery',
    label: 'Delhivery Surface',
    hint: 'Delhivery AWB',
    urlTemplate: (n: string) => `https://www.delhivery.com/track/package/${encodeURIComponent(n)}`,
  },
  {
    key: 'bluedart',
    label: 'BlueDart Air',
    hint: 'BlueDart Waybill',
    urlTemplate: (n: string) => `https://www.bluedart.com/tracking?awb=${encodeURIComponent(n)}`,
  },
  {
    key: 'dtdc',
    label: 'DTDC',
    hint: 'DTDC Consignment',
    urlTemplate: (n: string) => `https://www.dtdc.in/tracking.asp?strCnno=${encodeURIComponent(n)}`,
  },
  {
    key: 'local',
    label: 'Local Boutique Pickup',
    hint: 'Counter handover reference',
    urlTemplate: () => '',
  },
] as const;

interface DispatchTrackingModalProps {
  open: boolean;
  order: OrderDetail | null;
  onClose: () => void;
  onUpdated: (order: OrderDetail, message: string) => void;
}

export function DispatchTrackingModal({
  open,
  order,
  onClose,
  onUpdated,
}: DispatchTrackingModalProps) {
  const [courierName, setCourierName] = useState('India Post (Speed Post)');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [orderStatus, setOrderStatus] = useState('SHIPPED');
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (!open || !order) return;
    setErrorMsg(null);
    setCourierName(order.courier_name ?? 'India Post (Speed Post)');
    setTrackingNumber(order.tracking_number ?? '');
    setTrackingUrl(order.tracking_url ?? '');
    setOrderStatus(
      order.order_status === 'PENDING' || order.order_status === 'CONFIRMED'
        ? 'SHIPPED'
        : order.order_status,
    );
    setNotifyCustomer(true);
    submitLockRef.current = false;
  }, [open, order]);

  if (!open || !order) return null;

  const applyPreset = (preset: (typeof CARRIER_PRESETS)[number]) => {
    setCourierName(preset.label);
    if (trackingNumber.trim()) {
      setTrackingUrl(preset.urlTemplate(trackingNumber.trim()));
    } else {
      setTrackingUrl('');
    }
  };

  const handleTrackingNumberChange = (val: string) => {
    setTrackingNumber(val);
    const matched = CARRIER_PRESETS.find((p) =>
      courierName.toLowerCase().includes(p.label.toLowerCase().split(' ')[0]),
    );
    if (matched && val.trim()) {
      setTrackingUrl(matched.urlTemplate(val.trim()));
    }
  };

  const submitDispatch = async (targetStatus: string) => {
    if (submitLockRef.current) return; // synchronous double-click guard
    submitLockRef.current = true;
    setSaving(true);
    setErrorMsg(null);

    const res = await adminOrdersApi.dispatchOrder(order.id, {
      order_status: targetStatus,
      courier_name: courierName.trim() || undefined,
      tracking_number: trackingNumber.trim() || undefined,
      tracking_url: trackingUrl.trim() || undefined,
      notify_customer: notifyCustomer,
      expected_updated_at: order.updated_at,
    });

    setSaving(false);
    submitLockRef.current = false;

    if (res.ok && res.data) {
      onUpdated(res.data.data, res.data.message);
      onClose();
    } else {
      setErrorMsg(res.error?.message ?? 'Could not save tracking.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispatch-modal-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden shadow-xl">
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between bg-light-surface-container-low">
          <div>
            <h2 id="dispatch-modal-title" className="font-headline text-headline-md text-light-on-surface">
              Dispatch &amp; Carrier Tracking &mdash; #{order.order_number}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Assign India Post or courier consignment ID with race-safe status update
            </p>
          </div>
          <button
            type="button"
            aria-label="Close dispatch modal"
            onClick={onClose}
            className="w-8 h-8 rounded-md border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-gutter-lg flex flex-col gap-gutter-md">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-light-error bg-light-error-container text-light-on-error-container p-gutter-sm font-body text-body-sm"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-surface">Carrier Presets</span>
            <div className="flex flex-wrap gap-gutter-xs">
              {CARRIER_PRESETS.map((p) => {
                const active = courierName === p.label;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className={`px-gutter-sm py-1 rounded-full font-mono text-mono-sm border transition-colors ${
                      active
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md">
            <label className="sm:col-span-5 flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">Courier Name</span>
              <input
                id="dispCourierName"
                name="courier_name"
                type="text"
                value={courierName}
                onChange={(e) => setCourierName(e.target.value)}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <label className="sm:col-span-7 flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">
                Tracking Number (e.g. EE482910384IN)
              </span>
              <input
                id="dispTrackingNum"
                name="tracking_number"
                type="text"
                value={trackingNumber}
                onChange={(e) => handleTrackingNumberChange(e.target.value)}
                placeholder="Enter India Post or AWB number"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-md"
              />
            </label>
            <label className="sm:col-span-12 flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">
                Tracking URL (auto-populated for India Post / Delhivery / BlueDart / DTDC)
              </span>
              <input
                id="dispTrackingUrl"
                name="tracking_url"
                type="url"
                value={trackingUrl}
                onChange={(e) => setTrackingUrl(e.target.value)}
                placeholder="https://www.indiapost.gov.in/..."
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm text-light-primary"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-gutter-sm cursor-pointer rounded-md border border-dashed border-light-outline bg-light-surface-container-low px-gutter-md py-gutter-sm">
            <input
              id="dispNotifyCustomer"
              type="checkbox"
              checked={notifyCustomer}
              onChange={(e) => setNotifyCustomer(e.target.checked)}
              className="w-4 h-4 rounded accent-light-primary"
            />
            <span className="font-body text-body-sm text-light-on-surface">
              Send customer notification (ORDER_SHIPPED / ORDER_DELIVERED)
            </span>
          </label>
        </div>

        <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            Current: {order.order_status}
          </span>
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitDispatch(orderStatus)}
              className="px-gutter-md py-gutter-xs rounded border border-light-primary text-light-primary bg-light-surface-container-lowest font-body text-label-md disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Tracking'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitDispatch('DELIVERED')}
              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md disabled:opacity-60"
            >
              Mark as Delivered
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
