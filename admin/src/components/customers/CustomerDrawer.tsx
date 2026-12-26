import { useState } from 'react';
import { adminCustomersApi } from '../../api/adminCustomers';
import type { CustomerAddress, CustomerDetail } from '../../types/customers';
import { DeleteConfirmModal } from '../catalog/DeleteConfirmModal';
import { AddressFormModal } from './AddressFormModal';

interface CustomerDrawerProps {
  customer: CustomerDetail | null;
  loading: boolean;
  onClose: () => void;
  onEditProfile: (customer: CustomerDetail) => void;
  onRefresh: (id: string, msg: string) => void;
  onError: (msg: string) => void;
}

export function CustomerDrawer({
  customer,
  loading,
  onClose,
  onEditProfile,
  onRefresh,
  onError,
}: CustomerDrawerProps) {
  const [tab, setTab] = useState<'profile' | 'addresses' | 'orders'>('profile');
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<CustomerAddress | null>(null);
  const [deletingAddress, setDeletingAddress] = useState<CustomerAddress | null>(null);
  const [busy, setBusy] = useState(false);

  if (!customer && !loading) return null;

  const handleToggleStatus = async () => {
    if (!customer) return;
    setBusy(true);
    const res = await adminCustomersApi.setCustomerStatus(customer.id, !customer.is_active);
    setBusy(false);
    if (res.ok && res.data) {
      onRefresh(customer.id, res.data.message);
    } else {
      onError(res.error?.message ?? 'Failed to update status.');
    }
  };

  const handleSetDefault = async (addr: CustomerAddress) => {
    setBusy(true);
    const res = await adminCustomersApi.upsertAddress({
      id: addr.id,
      user_id: addr.user_id,
      address_line_1: addr.address_line_1,
      address_line_2: addr.address_line_2,
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode,
      is_default: true,
    });
    setBusy(false);
    if (res.ok && res.data) {
      onRefresh(addr.user_id, 'Default shipping address updated.');
    } else {
      onError(res.error?.message ?? 'Failed to set default address.');
    }
  };

  const handleConfirmDeleteAddress = async () => {
    if (!deletingAddress) return;
    const uid = deletingAddress.user_id;
    const res = await adminCustomersApi.deleteAddress(deletingAddress.id);
    if (res.ok && res.data) {
      setDeletingAddress(null);
      onRefresh(uid, res.data.message);
    } else {
      setDeletingAddress(null);
      onError(res.error?.message ?? 'Failed to delete address.');
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-40 bg-light-on-surface/45 flex justify-end" onClick={onClose}>
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Customer details"
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xl bg-light-surface-container-lowest border-l border-light-outline-variant h-full flex flex-col shadow-xl"
        >
          {loading || !customer ? (
            <div className="p-gutter-xl font-body text-body-sm text-light-on-surface-variant">
              Loading customer profile...
            </div>
          ) : (
            <>
              <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-start justify-between gap-gutter-sm">
                <div className="min-w-0">
                  <div className="flex items-center gap-gutter-xs flex-wrap">
                    <h2 className="font-headline text-headline-sm text-light-on-surface truncate">
                      {customer.username}
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                        customer.is_active
                          ? 'bg-light-success-container text-light-on-success-container'
                          : 'bg-light-error-container text-light-on-error-container'
                      }`}
                    >
                      {customer.is_active ? 'Active' : 'Deactivated'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-light-surface-container font-mono text-[11px] uppercase text-light-on-surface-variant">
                      {customer.auth_provider}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                    {customer.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close drawer"
                  className="p-1 rounded hover:bg-light-surface-container"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              <div className="px-gutter-lg border-b border-light-outline-variant flex items-center gap-gutter-md">
                {(['profile', 'addresses', 'orders'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`py-gutter-sm font-body text-label-md border-b-2 transition-colors ${
                      tab === t
                        ? 'border-light-primary text-light-primary'
                        : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {t === 'profile'
                      ? 'Profile'
                      : t === 'addresses'
                        ? `Addresses (${customer.addresses.length})`
                        : `Orders (${customer.order_count})`}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-md">
                {tab === 'profile' && (
                  <div className="flex flex-col gap-gutter-md">
                    <div className="grid grid-cols-2 gap-gutter-sm">
                      <div className="rounded-lg border border-light-outline-variant p-gutter-sm">
                        <div className="font-body text-label-sm text-light-on-surface-variant">Phone</div>
                        <div className="font-mono text-mono-sm text-light-on-surface mt-1">
                          {customer.phone ?? '—'}
                        </div>
                      </div>
                      <div className="rounded-lg border border-light-outline-variant p-gutter-sm">
                        <div className="font-body text-label-sm text-light-on-surface-variant">Gender</div>
                        <div className="font-body text-body-sm text-light-on-surface mt-1">
                          {customer.gender ?? 'Unspecified'}
                        </div>
                      </div>
                      <div className="rounded-lg border border-light-outline-variant p-gutter-sm">
                        <div className="font-body text-label-sm text-light-on-surface-variant">Lifetime Spend</div>
                        <div className="font-headline text-headline-sm text-light-on-surface mt-1 tabular-nums">
                          {customer.total_spend_display}
                        </div>
                      </div>
                      <div className="rounded-lg border border-light-outline-variant p-gutter-sm">
                        <div className="font-body text-label-sm text-light-on-surface-variant">Joined</div>
                        <div className="font-body text-body-sm text-light-on-surface mt-1">
                          {new Date(customer.created_at).toLocaleDateString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
                      <button
                        type="button"
                        onClick={() => onEditProfile(customer)}
                        className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">edit</span>
                        <span>Edit Profile</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleStatus()}
                        className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low font-body text-label-md disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          {customer.is_active ? 'person_off' : 'person_check'}
                        </span>
                        <span>{customer.is_active ? 'Deactivate Account' : 'Reactivate Account'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {tab === 'addresses' && (
                  <div className="flex flex-col gap-gutter-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-body text-label-md text-light-on-surface">
                        Saved Shipping Addresses
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAddress(null);
                          setAddressModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          add_location_alt
                        </span>
                        <span>Add Address</span>
                      </button>
                    </div>

                    {customer.addresses.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-light-outline-variant p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                        No saved addresses yet.
                      </div>
                    ) : (
                      customer.addresses.map((addr) => (
                        <div
                          key={addr.id}
                          className={`rounded-lg border p-gutter-sm flex flex-col gap-gutter-xs ${
                            addr.is_default
                              ? 'border-light-primary bg-light-surface-container-low'
                              : 'border-light-outline-variant'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-gutter-xs">
                            <div className="font-body text-body-sm text-light-on-surface">
                              <div>{addr.address_line_1}</div>
                              {addr.address_line_2 && <div>{addr.address_line_2}</div>}
                              <div className="text-light-on-surface-variant">
                                {addr.city}, {addr.state} &ndash;{' '}
                                <span className="font-mono">{addr.pincode}</span>
                              </div>
                            </div>
                            {addr.is_default && (
                              <span className="px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm shrink-0">
                                Default
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-gutter-sm pt-1">
                            {!addr.is_default && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleSetDefault(addr)}
                                className="font-body text-label-sm text-light-primary hover:underline"
                              >
                                Set Default
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAddress(addr);
                                setAddressModalOpen(true);
                              }}
                              className="font-body text-label-sm text-light-on-surface-variant hover:text-light-primary"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingAddress(addr)}
                              className="font-body text-label-sm text-light-error hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {tab === 'orders' && (
                  <div className="flex flex-col gap-gutter-sm">
                    {customer.recent_orders.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-light-outline-variant p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                        This customer has not placed any orders yet.
                      </div>
                    ) : (
                      customer.recent_orders.map((ord) => (
                        <div
                          key={ord.id}
                          className="rounded-lg border border-light-outline-variant p-gutter-sm flex items-center justify-between gap-gutter-sm"
                        >
                          <div>
                            <div className="font-mono text-mono-sm text-light-primary">
                              #{ord.order_number}
                            </div>
                            <div className="font-body text-body-sm text-light-on-surface-variant">
                              {new Date(ord.created_at).toLocaleDateString()} &bull; {ord.order_status}
                              {ord.courier_name ? ` • ${ord.courier_name}` : ''}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                              {ord.total_display}
                            </div>
                            <div className="font-body text-label-sm text-light-on-surface-variant">
                              {ord.payment_status}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>

      {customer && (
        <AddressFormModal
          open={addressModalOpen}
          userId={customer.id}
          editing={editingAddress}
          onClose={() => setAddressModalOpen(false)}
          onSaved={(msg) => onRefresh(customer.id, msg)}
        />
      )}

      <DeleteConfirmModal
        open={deletingAddress !== null}
        title="Delete Saved Address?"
        description={
          deletingAddress
            ? `Remove "${deletingAddress.address_line_1}, ${deletingAddress.city}" from this customer's address book?`
            : ''
        }
        onCancel={() => setDeletingAddress(null)}
        onConfirm={() => void handleConfirmDeleteAddress()}
      />
    </>
  );
}
