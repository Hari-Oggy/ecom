import { useEffect, useState, type FormEvent } from 'react';
import { adminCustomersApi } from '../../api/adminCustomers';
import type { CustomerDetail, CustomerListItem } from '../../types/customers';

interface CustomerFormModalProps {
  open: boolean;
  editing: CustomerListItem | CustomerDetail | null;
  onClose: () => void;
  onSaved: (customer: CustomerDetail, message: string) => void;
}

export function CustomerFormModal({ open, editing, onClose, onSaved }: CustomerFormModalProps) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('');
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setUsername(editing.username);
      setEmail(editing.email);
      setPhone(editing.phone ?? '');
      setGender(editing.gender ?? '');
      setPassword('');
      setIsActive(editing.is_active);
    } else {
      setUsername('');
      setEmail('');
      setPhone('');
      setGender('');
      setPassword('');
      setIsActive(true);
    }
  }, [open, editing]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await adminCustomersApi.upsertCustomer({
      id: editing?.id,
      username: username.trim(),
      email: email.trim(),
      phone: phone.trim() || null,
      gender: gender || null,
      password: password.trim() || null,
      is_active: isActive,
    });
    setSubmitting(false);
    if (res.ok && res.data) {
      onSaved(res.data.customer, res.data.message);
      onClose();
    } else {
      setError(res.error?.message ?? 'Could not save customer.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customerFormTitle"
    >
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg w-full max-w-lg overflow-hidden">
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
          <div>
            <h2 id="customerFormTitle" className="font-headline text-headline-sm text-light-on-surface">
              {editing ? 'Edit Customer' : 'Add Customer'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {editing
                ? 'Update customer profile details or account status.'
                : 'Create a new registered customer account.'}
            </p>
          </div>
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

        <form onSubmit={(e) => void handleSubmit(e)} className="p-gutter-lg flex flex-col gap-gutter-md">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-light-error/40 bg-light-error-container text-light-on-error-container px-gutter-sm py-gutter-xs font-body text-body-sm"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Username *</span>
              <input
                id="custUsername"
                name="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. ananya_rao"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Email Address *</span>
              <input
                id="custEmail"
                name="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@example.com"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Phone</span>
              <input
                id="custPhone"
                name="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Gender</span>
              <select
                id="custGender"
                name="gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              >
                <option value="">Unspecified</option>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              {editing ? 'Reset Password (optional)' : 'Initial Password (optional)'}
            </span>
            <input
              id="custPassword"
              name="password"
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={editing ? 'Leave blank to keep unchanged' : 'Min 6 characters'}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
            />
          </label>

          <label className="inline-flex items-center gap-gutter-xs font-body text-body-sm text-light-on-surface">
            <input
              id="custActive"
              name="is_active"
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded accent-light-primary"
            />
            <span>Account is active (can sign in and place orders)</span>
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
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
