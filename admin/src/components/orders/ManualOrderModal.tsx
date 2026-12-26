import { type FormEvent, useEffect, useRef, useState } from 'react';
import { adminOrdersApi } from '../../api/adminOrders';
import type { LookupCustomer, LookupProduct, OrderDetail } from '../../types/orders';

interface ManualOrderModalProps {
  open: boolean;
  customers: LookupCustomer[];
  products: LookupProduct[];
  onClose: () => void;
  onSaved: (order: OrderDetail, message: string) => void;
}

export function ManualOrderModal({
  open,
  customers,
  products,
  onClose,
  onSaved,
}: ManualOrderModalProps) {
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [userId, setUserId] = useState('');
  const [lines, setLines] = useState<{ product_id: string; quantity: number }[]>([]);
  const [shippingFee, setShippingFee] = useState('0');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [gateway, setGateway] = useState('MANUAL');
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [paymentRef, setPaymentRef] = useState('');
  const [markVerified, setMarkVerified] = useState(true);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitLockRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    // Generate one fresh idempotency key per modal session so rapid double-clicks deduplicate cleanly!
    setIdempotencyKey(crypto.randomUUID());
    setErrorMsg(null);
    setUserId(customers[0]?.id ?? '');
    setLines(products[0] ? [{ product_id: products[0].id, quantity: 1 }] : []);
    setShippingFee('0');
    setDiscountAmount('0');
    setCity('');
    setStateName('');
    setPincode('');
    setAddressLine('');
    setGateway('MANUAL');
    setPaymentMethod('upi');
    setPaymentRef('');
    setMarkVerified(true);
    setProofFile(null);
    setNotes('');
    submitLockRef.current = false;
  }, [open, customers, products]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitLockRef.current) return; // synchronous client double-click lock
    setErrorMsg(null);

    if (!userId) {
      setErrorMsg('Please select a customer.');
      return;
    }
    if (lines.length === 0 || lines.some((l) => !l.product_id || l.quantity <= 0)) {
      setErrorMsg('Add at least one valid product line item.');
      return;
    }

    submitLockRef.current = true;
    setSaving(true);

    const fd = new FormData();
    fd.append('idempotency_key', idempotencyKey);
    fd.append('user_id', userId);
    fd.append('items', JSON.stringify(lines));
    fd.append('shipping_fee', shippingFee || '0');
    fd.append('discount_amount', discountAmount || '0');
    fd.append(
      'shipping_address',
      JSON.stringify({
        address_line1: addressLine.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
      }),
    );
    fd.append('gateway', gateway);
    fd.append('payment_method', paymentMethod);
    if (paymentRef.trim()) fd.append('payment_reference', paymentRef.trim());
    fd.append('mark_verified', String(markVerified));
    if (notes.trim()) fd.append('customer_notes', notes.trim());
    if (proofFile) fd.append('payment_proof', proofFile);

    const res = await adminOrdersApi.upsertOrder(fd, idempotencyKey);
    setSaving(false);
    submitLockRef.current = false;

    if (res.ok && res.data) {
      onSaved(res.data.data, res.data.message);
      onClose();
    } else {
      setErrorMsg(res.error?.message ?? 'Could not record order.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-order-title"
    >
      <form
        method="post"
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden shadow-xl"
      >
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between bg-light-surface-container-low">
          <div>
            <h2 id="manual-order-title" className="font-headline text-headline-md text-light-on-surface">
              Record Manual Order &amp; Payment
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Idempotency-protected upsert (safe against fast double-clicks &amp; retries)
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="w-8 h-8 rounded-md border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-md">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-light-error bg-light-error-container text-light-on-error-container p-gutter-sm font-body text-body-sm"
            >
              {errorMsg}
            </div>
          )}

          {customers.length === 0 || products.length === 0 ? (
            <div className="rounded-md border border-dashed border-light-outline bg-light-surface-container-low p-gutter-md font-body text-body-sm text-light-on-surface-variant">
              Recording a manual order requires at least <strong>1 customer</strong> and{' '}
              <strong>1 active product</strong> in PostgreSQL. Add them first from Products &amp;
              Variants / Customers.
            </div>
          ) : (
            <>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-md text-light-on-surface">Customer *</span>
                <select
                  id="moCustomer"
                  name="user_id"
                  required
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.username} ({c.email})
                    </option>
                  ))}
                </select>
              </label>

              {/* Line items */}
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <span className="font-body text-label-md text-light-on-surface">Order Items *</span>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        { product_id: products[0]?.id ?? '', quantity: 1 },
                      ])
                    }
                    className="font-mono text-mono-sm text-light-primary hover:underline"
                  >
                    + Add Line Item
                  </button>
                </div>
                {lines.map((line, idx) => (
                  <div key={idx} className="flex items-center gap-gutter-xs">
                    <select
                      aria-label={`Line item ${idx + 1} product`}
                      value={line.product_id}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, product_id: e.target.value } : row,
                          ),
                        )
                      }
                      className="flex-1 rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.pd_name} ({p.sale_price_display})
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label={`Line item ${idx + 1} quantity`}
                      type="number"
                      min="1"
                      max="1000"
                      value={line.quantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, quantity: Number(e.target.value) || 1 } : row,
                          ),
                        )
                      }
                      className="w-20 rounded-md border border-light-outline-variant bg-light-surface-container-low px-2 py-gutter-xs font-mono text-mono-sm text-center"
                    />
                    {lines.length > 1 && (
                      <button
                        type="button"
                        aria-label="Remove item"
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 rounded text-light-error hover:bg-light-error-container"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm">Gateway</span>
                  <select
                    id="moGateway"
                    value={gateway}
                    onChange={(e) => setGateway(e.target.value)}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-2 py-gutter-xs font-mono text-mono-sm"
                  >
                    <option value="MANUAL">MANUAL</option>
                    <option value="BANK_TRANSFER">BANK_TRANSFER</option>
                    <option value="COD">COD</option>
                    <option value="RAZORPAY">RAZORPAY</option>
                    <option value="CASHFREE">CASHFREE</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm">Method</span>
                  <select
                    id="moMethod"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-2 py-gutter-xs font-mono text-mono-sm"
                  >
                    <option value="upi">UPI</option>
                    <option value="netbanking">Netbanking</option>
                    <option value="card">Card</option>
                    <option value="cod">COD</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm">Shipping (₹)</span>
                  <input
                    id="moShipping"
                    type="number"
                    min="0"
                    step="0.01"
                    value={shippingFee}
                    onChange={(e) => setShippingFee(e.target.value)}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-2 py-gutter-xs font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm">Discount (₹)</span>
                  <input
                    id="moDiscount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-2 py-gutter-xs font-mono text-mono-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm">UTR / Payment Reference</span>
                  <input
                    id="moPaymentRef"
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="e.g. 435910284712"
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm">Payment Proof Image (optional)</span>
                  <input
                    id="moProofFile"
                    type="file"
                    accept="image/*"
                    onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-body-sm font-mono file:mr-2 file:py-1 file:px-2 file:rounded file:border file:border-light-outline-variant file:bg-light-surface-container-lowest file:text-light-primary"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                <input
                  id="moCity"
                  type="text"
                  placeholder="City"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
                />
                <input
                  id="moState"
                  type="text"
                  placeholder="State"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
                />
                <input
                  id="moPincode"
                  type="text"
                  placeholder="Pincode"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                />
              </div>

              <input
                id="moAddress"
                type="text"
                placeholder="Address line 1"
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
              />

              <input
                id="moNotes"
                type="text"
                placeholder="Customer / cutting notes (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
              />

              {gateway !== 'COD' && (
                <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
                  <input
                    id="moMarkVerified"
                    type="checkbox"
                    checked={markVerified}
                    onChange={(e) => setMarkVerified(e.target.checked)}
                    className="w-4 h-4 rounded accent-light-primary"
                  />
                  <span className="font-body text-body-sm text-light-on-surface">
                    Mark payment verified &amp; order CONFIRMED immediately
                  </span>
                </label>
              )}
            </>
          )}
        </div>

        <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <span className="font-mono text-mono-sm text-light-on-surface-variant truncate">
            Idempotency: {idempotencyKey.slice(0, 8)}…
          </span>
          <div className="flex gap-gutter-sm">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || customers.length === 0 || products.length === 0}
              className="px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary disabled:opacity-50 font-body text-label-md"
            >
              {saving ? 'Recording...' : 'Create Order'}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
