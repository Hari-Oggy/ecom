import { useEffect, useState, type FormEvent } from 'react';
import { adminCustomersApi } from '../../api/adminCustomers';
import type { CustomerAddress } from '../../types/customers';

interface AddressFormModalProps {
  open: boolean;
  userId: string;
  editing: CustomerAddress | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function AddressFormModal({
  open,
  userId,
  editing,
  onClose,
  onSaved,
}: AddressFormModalProps) {
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setLine1(editing.address_line_1);
      setLine2(editing.address_line_2 ?? '');
      setCity(editing.city);
      setStateName(editing.state);
      setPincode(editing.pincode);
      setIsDefault(editing.is_default);
    } else {
      setLine1('');
      setLine2('');
      setCity('');
      setStateName('');
      setPincode('');
      setIsDefault(false);
    }
  }, [open, editing]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await adminCustomersApi.upsertAddress({
      id: editing?.id,
      user_id: userId,
      address_line_1: line1.trim(),
      address_line_2: line2.trim() || null,
      city: city.trim(),
      state: stateName.trim(),
      pincode: pincode.trim(),
      is_default: isDefault,
    });
    setSubmitting(false);
    if (res.ok && res.data) {
      onSaved(res.data.message);
      onClose();
    } else {
      setError(res.error?.message ?? 'Could not save address.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="addressFormTitle"
    >
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg w-full max-w-md overflow-hidden">
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
          <h2 id="addressFormTitle" className="font-headline text-headline-sm text-light-on-surface">
            {editing ? 'Edit Shipping Address' : 'Add Shipping Address'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-gutter-lg flex flex-col gap-gutter-sm">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-light-error/40 bg-light-error-container text-light-on-error-container px-gutter-sm py-gutter-xs font-body text-body-sm"
            >
              {error}
            </div>
          )}

          <label className="flex flex-col gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">Address Line 1 *</span>
            <input
              id="addrLine1"
              name="address_line_1"
              required
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
              placeholder="Flat / House No., Street"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">Address Line 2</span>
            <input
              id="addrLine2"
              name="address_line_2"
              value={line2}
              onChange={(e) => setLine2(e.target.value)}
              placeholder="Area, Landmark (optional)"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
            />
          </label>
          <div className="grid grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">City *</span>
              <input
                id="addrCity"
                name="city"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Chennai"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">State *</span>
              <input
                id="addrState"
                name="state"
                required
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="Tamil Nadu"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">PIN / Postal Code *</span>
            <input
              id="addrPincode"
              name="pincode"
              required
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              placeholder="600017"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
            />
          </label>
          <label className="inline-flex items-center gap-gutter-xs font-body text-body-sm text-light-on-surface pt-1">
            <input
              id="addrDefault"
              name="is_default"
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="w-4 h-4 rounded accent-light-primary"
            />
            <span>Set as default shipping address</span>
          </label>

          <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-gutter-xs">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low font-body text-label-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editing ? 'Save Address' : 'Add Address'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
