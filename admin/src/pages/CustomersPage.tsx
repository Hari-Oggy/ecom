import { useEffect, useState } from 'react';
import { adminCustomersApi } from '../api/adminCustomers';
import { AdminLayout } from '../components/AdminLayout';
import { DeleteConfirmModal } from '../components/catalog/DeleteConfirmModal';
import { PaginationBar } from '../components/catalog/PaginationBar';
import { CustomerDrawer } from '../components/customers/CustomerDrawer';
import { CustomerFormModal } from '../components/customers/CustomerFormModal';
import { useCustomersStore } from '../store/useCustomersStore';
import type { CustomerDetail, CustomerListItem } from '../types/customers';

const KPI_ICONS: Record<string, string> = {
  total: 'group',
  active: 'verified_user',
  buyers: 'shopping_bag',
  spend: 'payments',
};

export function CustomersPage() {
  const {
    kpiCards,
    customers,
    pagination,
    loading,
    toast,
    search,
    authProviderFilter,
    genderFilter,
    statusFilter,
    ordersFilter,
    activeCustomer,
    detailLoading,
    setToast,
    setSearch,
    setFilters,
    clearFilters,
    fetchCustomers,
    openCustomerDrawer,
    setActiveCustomer,
  } = useCustomersStore();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerListItem | CustomerDetail | null>(null);
  const [deleting, setDeleting] = useState<CustomerListItem | null>(null);
  const [deleteBlockedMsg, setDeleteBlockedMsg] = useState<string | null>(null);

  useEffect(() => {
    void fetchCustomers();
  }, [fetchCustomers]);

  useEffect(() => {
    const t = window.setTimeout(() => void fetchCustomers({ page: 1 }), 250);
    return () => window.clearTimeout(t);
  }, [search, fetchCustomers]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast, setToast]);

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    const res = await adminCustomersApi.deleteCustomer(deleting.id);
    if (res.ok && res.data) {
      setDeleting(null);
      setDeleteBlockedMsg(null);
      if (activeCustomer?.id === deleting.id) setActiveCustomer(null);
      setToast({ kind: 'success', text: res.data.message });
      void fetchCustomers();
    } else if (res.status === 409 && res.error?.can_archive) {
      setDeleteBlockedMsg(res.error.message);
    } else {
      setDeleting(null);
      setDeleteBlockedMsg(null);
      setToast({ kind: 'error', text: res.error?.message ?? 'Failed to delete customer.' });
    }
  };

  const handleDeactivateInstead = async () => {
    if (!deleting) return;
    const res = await adminCustomersApi.setCustomerStatus(deleting.id, false);
    setDeleting(null);
    setDeleteBlockedMsg(null);
    if (res.ok && res.data) {
      setToast({ kind: 'success', text: res.data.message });
      void fetchCustomers();
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Failed to deactivate customer.' });
    }
  };

  return (
    <AdminLayout
      title="Customers"
      subtitle="Registered shopper profiles, saved addresses, and lifetime order history"
      showSearch={false}
      headerAction={
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md shrink-0 whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            person_add
          </span>
          <span>Add Customer</span>
        </button>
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

        {/* 4 Backend KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-sm">
          {kpiCards.map((card) => (
            <div
              key={card.key}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  {card.title}
                </span>
                <span
                  className={`material-symbols-outlined text-title-md ${
                    card.tone === 'warning'
                      ? 'text-light-warning'
                      : card.tone === 'positive'
                        ? 'text-light-success'
                        : 'text-light-primary'
                  }`}
                  aria-hidden="true"
                >
                  {KPI_ICONS[card.key] ?? 'group'}
                </span>
              </div>
              <div className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {card.value}
              </div>
              <div className="font-body text-body-sm text-light-on-surface-variant">
                {card.subtitle}
              </div>
            </div>
          ))}
        </section>

        {/* Filters */}
        <section className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <label className="relative flex items-center w-64">
            <span
              aria-hidden="true"
              className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-md pointer-events-none"
            >
              search
            </span>
            <input
              id="customerSearchInput"
              name="customer_search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, city, PIN..."
              className="w-full rounded-full border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-xs font-body text-body-sm"
            />
          </label>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select
              id="custAuthFilter"
              name="auth_provider"
              aria-label="Filter by sign-in method"
              value={authProviderFilter}
              onChange={(e) => setFilters({ authProviderFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">All Sign-in Methods</option>
              <option value="email">Email &amp; Password</option>
              <option value="google">Google SSO</option>
            </select>

            <select
              id="custGenderFilter"
              name="gender_filter"
              aria-label="Filter by gender"
              value={genderFilter}
              onChange={(e) => setFilters({ genderFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">All Genders</option>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
              <option value="OTHER">Other</option>
              <option value="UNSPECIFIED">Unspecified</option>
            </select>

            <select
              id="custOrdersFilter"
              name="orders_filter"
              aria-label="Filter by order activity"
              value={ordersFilter}
              onChange={(e) => setFilters({ ordersFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">All Customers</option>
              <option value="HAS_ORDERS">Has Orders</option>
              <option value="NO_ORDERS">No Orders Yet</option>
            </select>

            <select
              id="custStatusFilter"
              name="status_filter"
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setFilters({ statusFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Deactivated</option>
            </select>

            <button
              type="button"
              onClick={clearFilters}
              className="font-body text-label-sm text-light-primary hover:underline"
            >
              Clear
            </button>
          </div>
        </section>

        {/* Customers Table */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="pl-gutter-md pr-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                    Customer
                  </th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                    Phone &amp; Gender
                  </th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                    Default Address
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant text-right">
                    Orders &amp; Spend
                  </th>
                  <th className="pl-gutter-md pr-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">
                    Joined
                  </th>
                  <th className="pl-gutter-xs pr-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {customers.length > 0 ? (
                  customers.map((c) => (
                    <tr key={c.id} className="hover:bg-light-surface-container-low/60">
                      <td
                        onClick={() => void openCustomerDrawer(c.id)}
                        className="pl-gutter-md pr-gutter-xs py-gutter-sm cursor-pointer"
                      >
                        <div className="flex items-center gap-gutter-xs">
                          <span className="font-body text-label-md text-light-primary hover:underline">
                            {c.username}
                          </span>
                          {!c.is_active && (
                            <span className="px-1.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-[11px]">
                              Deactivated
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded bg-light-surface-container font-mono text-[10px] uppercase text-light-on-surface-variant">
                            {c.auth_provider}
                          </span>
                        </div>
                        <div className="font-body text-body-sm text-light-on-surface-variant">
                          {c.email}
                        </div>
                      </td>
                      <td className="px-gutter-xs py-gutter-sm">
                        <div className="font-mono text-mono-sm text-light-on-surface">
                          {c.phone ?? '—'}
                        </div>
                        <div className="font-body text-body-sm text-light-on-surface-variant">
                          {c.gender ?? 'Unspecified'}
                        </div>
                      </td>
                      <td
                        onClick={() => void openCustomerDrawer(c.id)}
                        className="px-gutter-xs py-gutter-sm cursor-pointer"
                      >
                        {c.default_address ? (
                          <div>
                            <div className="font-body text-body-sm text-light-on-surface">
                              {c.default_address.city}, {c.default_address.state}
                            </div>
                            <div className="font-mono text-mono-sm text-light-on-surface-variant">
                              PIN {c.default_address.pincode} ({c.address_count} saved)
                            </div>
                          </div>
                        ) : (
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            No saved address
                          </span>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right">
                        <div className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                          {c.total_spend_display}
                        </div>
                        <div className="font-body text-body-sm text-light-on-surface-variant">
                          {c.order_count} order(s)
                        </div>
                      </td>
                      <td className="pl-gutter-md pr-gutter-xs py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                        {new Date(c.created_at).toLocaleDateString()}
                      </td>
                      <td className="pl-gutter-xs pr-gutter-md py-gutter-sm text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void openCustomerDrawer(c.id)}
                            title="View Profile & Addresses"
                            className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-primary"
                          >
                            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                              visibility
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(c);
                              setFormOpen(true);
                            }}
                            title="Edit Customer"
                            className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-primary"
                          >
                            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                              edit
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteBlockedMsg(null);
                              setDeleting(c);
                            }}
                            title="Delete Customer"
                            className="p-1.5 rounded hover:bg-light-error-container text-light-on-surface-variant hover:text-light-error"
                          >
                            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                              delete
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-gutter-md py-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant"
                    >
                      {loading ? 'Loading customers...' : 'No customers matched the current filters.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            pagination={pagination}
            itemLabel="customers"
            onPageChange={(page) => void fetchCustomers({ page })}
            onLimitChange={(limit) => void fetchCustomers({ page: 1, limit })}
          />
        </section>
      </div>

      <CustomerDrawer
        customer={activeCustomer}
        loading={detailLoading}
        onClose={() => setActiveCustomer(null)}
        onEditProfile={(c) => {
          setEditing(c);
          setFormOpen(true);
        }}
        onRefresh={(id, msg) => {
          setToast({ kind: 'success', text: msg });
          void openCustomerDrawer(id);
          void fetchCustomers();
        }}
        onError={(msg) => setToast({ kind: 'error', text: msg })}
      />

      <CustomerFormModal
        open={formOpen}
        editing={editing}
        onClose={() => setFormOpen(false)}
        onSaved={(saved, msg) => {
          setToast({ kind: 'success', text: msg });
          if (activeCustomer?.id === saved.id) setActiveCustomer(saved);
          void fetchCustomers();
        }}
      />

      <DeleteConfirmModal
        open={deleting !== null}
        title={deleteBlockedMsg ? 'Deactivate Customer Instead?' : 'Delete Customer Account?'}
        description={
          deleteBlockedMsg ??
          (deleting
            ? `Permanently delete "${deleting.username}" (${deleting.email}) and their saved addresses?`
            : '')
        }
        confirmLabel={deleteBlockedMsg ? 'Deactivate Account' : 'Delete Customer'}
        onCancel={() => {
          setDeleting(null);
          setDeleteBlockedMsg(null);
        }}
        onConfirm={() => {
          if (deleteBlockedMsg) {
            void handleDeactivateInstead();
          } else {
            void handleConfirmDelete();
          }
        }}
      />
    </AdminLayout>
  );
}
