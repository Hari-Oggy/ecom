import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { adminDashboardApi } from '../api/adminDashboard';
import { useAuthStore } from '../store/useAuthStore';
import { useDashboardStore } from '../store/useDashboardStore';
import type { NotificationFilter } from '../types/dashboard';

interface AdminLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  headerAction?: ReactNode;
  showSearch?: boolean;
}

const NAV_GROUPS = [
  {
    heading: 'Overview',
    items: [{ label: 'Dashboard', to: '/dashboard', icon: 'dashboard' }],
  },
  {
    heading: 'Catalog',
    items: [{ label: 'Products & Variants', to: '/products', icon: 'checkroom' }],
  },
  {
    heading: 'Sales',
    items: [{ label: 'Orders & Payments', to: '/orders', icon: 'receipt_long' }],
  },
  {
    heading: 'Engagement',
    items: [
      { label: 'Reviews & Enquiries', to: '/reviews', icon: 'rate_review', showModBadge: true },
      { label: 'Customers', to: '/customers', icon: 'group' },
    ],
  },
  {
    heading: 'Storefront',
    items: [
      { label: 'Banners', to: '/banners', icon: 'photo_library' },
      { label: 'SEO & CMS', to: '/seo', icon: 'travel_explore' },
      { label: 'Site Settings', to: '/settings', icon: 'settings' },
    ],
  },
] as const;

const NOTIF_FILTERS: { key: NotificationFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'orders', label: 'Orders' },
  { key: 'payments', label: 'Payments' },
  { key: 'enquiries', label: 'Enquiries' },
];

type AccountModal = 'details' | 'password' | 'signout' | null;

export function AdminLayout({
  title,
  subtitle,
  children,
  headerAction,
  showSearch = true,
}: AdminLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { admin, logout } = useAuthStore();
  const {
    dashboard,
    notifications,
    notifLoading,
    notifFilter,
    searchQuery,
    setSearchQuery,
    setNotifFilter,
    fetchNotifications,
    markNotificationRead,
    markAllRead,
  } = useDashboardStore();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<AccountModal>(null);

  const [curPassword, setCurPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdFeedback, setPwdFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pwdSaving, setPwdSaving] = useState(false);

  const notifRef = useRef<HTMLDivElement | null>(null);
  const acctRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    const onOutsideClick = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
      if (acctRef.current && !acctRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotifOpen(false);
        setAccountMenuOpen(false);
        setActiveModal(null);
        setMobileNavOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const unreadBadge =
    (notifications?.unread_count ?? dashboard?.unread_notifications_count ?? 0) +
    (notifications?.essential_alerts_count ?? 0);

  const modQueueCard = dashboard?.dashboard_cards.find((c) => c.key === 'moderation_queue');
  const modQueueCount = modQueueCard?.count ?? 0;

  const initials = admin?.username ? admin.username.slice(0, 2).toUpperCase() : 'AD';

  const handleToggleNotif = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) {
      void fetchNotifications(notifFilter);
    }
  };

  const handleChangePasswordSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setPwdFeedback({ kind: 'err', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdFeedback({ kind: 'err', text: 'Confirmation password does not match.' });
      return;
    }
    setPwdSaving(true);
    setPwdFeedback(null);
    try {
      const { status, data } = await adminDashboardApi.changePassword(curPassword, newPassword);
      if (status === 200 && data.success) {
        setPwdFeedback({ kind: 'ok', text: data.message });
        setCurPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setPwdFeedback({ kind: 'err', text: data.message || 'Could not update password.' });
      }
    } catch {
      setPwdFeedback({ kind: 'err', text: 'Network error while updating password.' });
    } finally {
      setPwdSaving(false);
    }
  };

  const handleConfirmSignOut = async () => {
    setActiveModal(null);
    await logout();
    navigate('/login', { replace: true });
  };

  const renderSidebarContent = () => (
    <>
      <div className="p-gutter-md flex flex-col gap-gutter-lg">
        {/* Brand Anchor */}
        <Link to="/dashboard" className="flex items-center gap-gutter-sm">
          <div className="w-10 h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xs flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src="/console/uploads/lunara-fashion_-elegant-feminine-logo-ca07cf.png"
              alt="Lunara Fashion"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="font-headline text-title-lg text-light-primary leading-tight">Lunara</div>
            <div className="font-body text-body-sm text-light-on-surface-variant">Admin Console</div>
          </div>
        </Link>

        {/* Navigation Groups */}
        <nav aria-label="Admin navigation" className="flex flex-col gap-gutter-md">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading} className="flex flex-col gap-gutter-xs">
              <span className="px-gutter-sm font-body text-label-sm text-light-on-surface-variant uppercase">
                {group.heading}
              </span>
              {group.items.map((item) => {
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileNavOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-sm rounded transition-colors duration-state-change ${
                      active
                        ? 'bg-light-primary text-light-on-primary'
                        : 'text-light-on-surface hover:bg-light-surface-container'
                    }`}
                  >
                    <span className="flex items-center gap-gutter-sm min-w-0">
                      <span
                        className={`material-symbols-outlined text-title-md ${
                          active ? 'text-light-on-primary' : 'text-light-on-surface-variant'
                        }`}
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                      <span className="font-body text-label-md truncate">{item.label}</span>
                    </span>
                    {'showModBadge' in item && item.showModBadge && modQueueCount > 0 && (
                      <span
                        className={`px-gutter-xs py-0.5 rounded-full font-mono text-mono-sm tabular-nums ${
                          active
                            ? 'bg-light-on-primary text-light-primary'
                            : 'bg-light-secondary-container text-light-on-secondary-container'
                        }`}
                      >
                        {modQueueCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Super Admin Profile Footer */}
      <div ref={acctRef} className="p-gutter-md border-t border-light-outline-variant relative">
        <button
          type="button"
          aria-expanded={accountMenuOpen}
          onClick={() => setAccountMenuOpen((o) => !o)}
          className="w-full flex items-center justify-between gap-gutter-sm text-left rounded-md p-1 hover:bg-light-surface-container transition-colors"
        >
          <div className="flex items-center gap-gutter-sm min-w-0">
            {admin?.avatar_url ? (
              <img
                src={admin.avatar_url}
                alt={admin.username}
                className="w-9 h-9 rounded-full object-cover border border-light-outline-variant shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-body text-label-md shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-body text-label-md text-light-on-surface truncate">
                {admin?.username ?? 'Operator'}
              </div>
              <div className="font-body text-body-sm text-light-on-surface-variant truncate">
                Super Admin
              </div>
            </div>
          </div>
          <span
            className="material-symbols-outlined text-title-md text-light-on-surface-variant shrink-0"
            aria-hidden="true"
          >
            unfold_more
          </span>
        </button>

        {accountMenuOpen && (
          <div className="absolute bottom-16 left-gutter-md right-gutter-md z-40 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-sm flex flex-col gap-gutter-xs shadow-sm">
            <div className="px-gutter-sm py-gutter-xs border-b border-light-outline-variant">
              <div className="font-body text-label-md text-light-on-surface truncate">
                {admin?.username}
              </div>
              <div className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                {admin?.email}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                setActiveModal('details');
              }}
              className="text-left px-gutter-sm py-gutter-xs rounded hover:bg-light-surface-container font-body text-body-sm text-light-on-surface flex items-center gap-gutter-xs"
            >
              <span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">
                badge
              </span>
              <span>Account Details</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                setPwdFeedback(null);
                setActiveModal('password');
              }}
              className="text-left px-gutter-sm py-gutter-xs rounded hover:bg-light-surface-container font-body text-body-sm text-light-on-surface flex items-center gap-gutter-xs"
            >
              <span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">
                key
              </span>
              <span>Change Password</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                setActiveModal('signout');
              }}
              className="text-left px-gutter-sm py-gutter-xs rounded hover:bg-light-error-container font-body text-body-sm text-light-error flex items-center gap-gutter-xs border-t border-light-outline-variant mt-gutter-xs pt-gutter-xs"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                logout
              </span>
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-light-surface text-light-on-surface">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex w-56 shrink-0 bg-light-surface-container-low border-r border-light-outline-variant flex-col justify-between min-h-screen sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-light-on-surface/40"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] bg-light-surface-container-low border-r border-light-outline-variant flex flex-col justify-between min-h-screen">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-md sm:px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md sticky top-0 z-30">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                menu
              </span>
            </button>
            <div className="min-w-0">
              <h1 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface truncate">
                {title}
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-variant hidden sm:block">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm">
            {showSearch && (
              <search className="hidden md:block">
                <label className="relative flex items-center w-64">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-md pointer-events-none"
                  >
                    search
                  </span>
                  <input
                    id="adminGlobalSearch"
                    name="search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter orders, SKUs, reviews..."
                    className="w-full rounded-full border border-light-outline-variant bg-light-surface-container-low pl-10 pr-gutter-md py-gutter-xs font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                </label>
              </search>
            )}

            {/* Notification Bell + Popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                aria-label="View admin notifications"
                aria-expanded={notifOpen}
                onClick={handleToggleNotif}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-full border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  notifications
                </span>
                {unreadBadge > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-5 px-1 py-0.5 rounded-full bg-light-primary text-light-on-primary font-mono text-mono-sm leading-none tabular-nums text-center">
                    {unreadBadge > 99 ? '99+' : unreadBadge}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label="Admin notifications"
                  className="absolute right-0 mt-gutter-sm w-80 sm:w-96 z-40 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden shadow-sm"
                >
                  <header className="px-gutter-md py-gutter-sm bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
                    <span className="font-body text-label-md text-light-on-surface">
                      Admin Notifications
                    </span>
                    <button
                      type="button"
                      disabled={(notifications?.unread_count ?? 0) === 0}
                      onClick={() => void markAllRead()}
                      className="font-body text-label-sm text-light-primary hover:underline disabled:text-light-on-surface-variant disabled:no-underline"
                    >
                      Mark All as Read
                    </button>
                  </header>

                  {/* Filter pills */}
                  <div className="px-gutter-md py-gutter-xs bg-light-surface-container-lowest border-b border-light-outline-variant flex flex-wrap gap-1">
                    {NOTIF_FILTERS.map((f) => {
                      const active = notifFilter === f.key;
                      return (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setNotifFilter(f.key)}
                          className={`px-2 py-0.5 rounded-full font-mono text-mono-sm transition-colors ${
                            active
                              ? 'bg-light-primary text-light-on-primary'
                              : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="max-h-96 overflow-y-auto divide-y divide-light-outline-variant">
                    {notifLoading && !notifications && (
                      <div className="p-gutter-md font-body text-body-sm text-light-on-surface-variant">
                        Loading notifications...
                      </div>
                    )}

                    {/* Backend-derived Essential Operational Alerts */}
                    {notifications && notifications.essential_alerts.length > 0 && (
                      <div className="p-gutter-sm bg-light-surface-container-low flex flex-col gap-gutter-xs">
                        <span className="px-1 font-mono text-mono-sm text-light-secondary uppercase">
                          Essential Store Alerts
                        </span>
                        {notifications.essential_alerts.map((alert) => {
                          const toneClass =
                            alert.severity === 'error'
                              ? 'bg-light-error-container border-light-error/40 text-light-on-error-container'
                              : alert.severity === 'warning'
                                ? 'bg-light-warning-container border-light-warning/40 text-light-on-warning-container'
                                : 'bg-light-secondary-container border-light-secondary/30 text-light-on-secondary-container';
                          return (
                            <Link
                              key={alert.key}
                              to={alert.link}
                              onClick={() => setNotifOpen(false)}
                              className={`block rounded-md border p-gutter-xs hover:opacity-90 ${toneClass}`}
                            >
                              <div className="font-body text-label-md">{alert.title}</div>
                              <div className="font-body text-body-sm opacity-90">{alert.message}</div>
                            </Link>
                          );
                        })}
                      </div>
                    )}

                    {/* Persisted Notifications Table Rows */}
                    {notifications && notifications.items.length > 0 ? (
                      notifications.items.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.is_read) {
                              void markNotificationRead(n.id);
                            }
                          }}
                          className={`w-full text-left px-gutter-md py-gutter-sm flex items-start justify-between gap-gutter-sm hover:bg-light-surface-container-low transition-colors ${
                            n.is_read ? 'opacity-75' : 'bg-light-surface-container-lowest'
                          }`}
                        >
                          <div className="min-w-0 flex flex-col gap-0.5">
                            <div className="flex items-center gap-gutter-xs">
                              {!n.is_read && (
                                <span
                                  aria-label="Unread"
                                  className="w-2 h-2 rounded-full bg-light-primary shrink-0"
                                />
                              )}
                              <span className="font-body text-label-md text-light-on-surface truncate">
                                {n.title}
                              </span>
                            </div>
                            {n.message && (
                              <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
                                {n.message}
                              </p>
                            )}
                            <span className="font-mono text-mono-sm text-light-on-surface-variant">
                              {n.notification_type} &bull;{' '}
                              {new Date(n.created_at).toLocaleString()}
                            </span>
                          </div>
                        </button>
                      ))
                    ) : (
                      !notifLoading &&
                      (notifications?.essential_alerts.length ?? 0) === 0 && (
                        <div className="p-gutter-lg text-center flex flex-col items-center gap-gutter-xs">
                          <span
                            className="material-symbols-outlined text-headline-md text-light-on-surface-variant"
                            aria-hidden="true"
                          >
                            notifications_off
                          </span>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            No notifications or pending alerts right now.
                          </p>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>

            {headerAction}
          </div>
        </header>

        <main className="flex-1 p-gutter-md sm:p-gutter-lg">{children}</main>
      </div>

      {/* Account Details Modal */}
      {activeModal === 'details' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/40 p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="acct-details-title"
        >
          <div className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
              <h2 id="acct-details-title" className="font-headline text-title-lg text-light-on-surface">
                Admin Account Details
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setActiveModal(null)}
                className="p-1 rounded hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <div className="p-gutter-lg flex flex-col gap-gutter-sm font-body text-body-sm">
              <div className="flex justify-between py-1 border-b border-light-outline-variant">
                <span className="text-light-on-surface-variant">super_admins.id</span>
                <span className="font-mono text-mono-sm">#{admin?.id}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-light-outline-variant">
                <span className="text-light-on-surface-variant">username</span>
                <span className="font-mono text-mono-sm">{admin?.username}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-light-outline-variant">
                <span className="text-light-on-surface-variant">email</span>
                <span className="font-mono text-mono-sm">{admin?.email}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-light-outline-variant">
                <span className="text-light-on-surface-variant">phone</span>
                <span className="font-mono text-mono-sm">{admin?.phone || '—'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-light-outline-variant">
                <span className="text-light-on-surface-variant">google_oauth</span>
                <span className="font-mono text-mono-sm">
                  {admin?.has_google_linked ? 'Linked' : 'Not linked'}
                </span>
              </div>
              <div className="rounded bg-light-surface-container-low p-gutter-xs font-mono text-mono-sm text-light-on-surface-variant">
                password: [Argon2id hash — never exposed to client]
              </div>
            </div>
            <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md"
              >
                Done
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {activeModal === 'password' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/40 p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="acct-password-title"
        >
          <form
            method="post"
            onSubmit={handleChangePasswordSubmit}
            className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden"
          >
            <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
              <h2 id="acct-password-title" className="font-headline text-title-lg text-light-on-surface">
                Change Admin Password
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setActiveModal(null)}
                className="p-1 rounded hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <div className="p-gutter-lg flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm">Current Password</span>
                <input
                  id="adminCurPassword"
                  name="current_password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={curPassword}
                  onChange={(e) => setCurPassword(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-1.5 font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm">New Password</span>
                <input
                  id="adminNewPassword"
                  name="new_password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-1.5 font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm">Confirm New Password</span>
                <input
                  id="adminConfirmPassword"
                  name="confirm_password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-1.5 font-body text-body-md"
                />
              </label>
              {pwdFeedback && (
                <div
                  role={pwdFeedback.kind === 'err' ? 'alert' : 'status'}
                  className={`rounded px-gutter-sm py-1.5 font-body text-body-sm ${
                    pwdFeedback.kind === 'ok'
                      ? 'bg-light-success-container text-light-on-success-container'
                      : 'bg-light-error-container text-light-on-error-container'
                  }`}
                >
                  {pwdFeedback.text}
                </div>
              )}
            </div>
            <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pwdSaving}
                className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary disabled:opacity-60 font-body text-label-md"
              >
                {pwdSaving ? 'Updating...' : 'Update Password'}
              </button>
            </footer>
          </form>
        </div>
      )}

      {/* Sign Out Confirmation Modal */}
      {activeModal === 'signout' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/40 p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="acct-signout-title"
        >
          <div className="w-full max-w-sm bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant">
              <h2 id="acct-signout-title" className="font-headline text-title-lg text-light-on-surface">
                Sign Out of Admin Console?
              </h2>
            </header>
            <div className="p-gutter-lg font-body text-body-sm text-light-on-surface-variant">
              This will invalidate your current <span className="font-mono text-mono-sm">ecommerce_session</span>{' '}
              HttpOnly cookie and return you to the operator login screen.
            </div>
            <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmSignOut()}
                className="px-gutter-md py-gutter-xs rounded bg-light-error text-light-on-primary font-body text-label-md"
              >
                Sign Out
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
