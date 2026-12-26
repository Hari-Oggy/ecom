import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';

export function DashboardShellPage() {
  const navigate = useNavigate();
  const { admin, loading, logout } = useAuthStore();

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const initials = admin?.username ? admin.username.slice(0, 2).toUpperCase() : 'AD';

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <div className="w-9 h-9 rounded-md bg-light-surface-container-low border border-light-outline-variant p-1 flex items-center justify-center overflow-hidden">
            <img
              src="/console/uploads/lunara-fashion_-elegant-feminine-logo-ca07cf.png"
              alt="Lunara Fashion"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="font-headline text-title-lg text-light-primary leading-tight">Lunara Fashion</div>
            <div className="font-mono text-mono-sm text-light-on-surface-variant">Admin Console</div>
          </div>
        </div>

        <div className="flex items-center gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            {admin?.avatar_url ? (
              <img
                src={admin.avatar_url}
                alt={admin.username}
                className="w-9 h-9 rounded-full object-cover border border-light-outline-variant"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-body text-label-md">
                {initials}
              </div>
            )}
            <div className="hidden sm:block text-right">
              <div className="font-body text-label-md text-light-on-surface">{admin?.username}</div>
              <div className="font-mono text-mono-sm text-light-on-surface-variant">{admin?.email}</div>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={handleSignOut}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low font-body text-label-md text-light-on-surface transition-colors"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              logout
            </span>
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
        <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-sm">
          <span className="font-mono text-mono-sm text-light-success uppercase">Session Authenticated</span>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Welcome to Lunara Fashion Admin, {admin?.username}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Your HttpOnly Postgres-backed <span className="font-mono text-mono-sm">ecommerce_session</span> is active.
            Next pages will plug directly into this shell one by one (Overview Dashboard, Products &amp; Variants,
            Orders &amp; Payments, Customers, Reviews &amp; Enquiries, SEO &amp; CMS, Banners, Site Settings).
          </p>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
            <div className="font-mono text-mono-sm text-light-secondary uppercase">Username</div>
            <div className="font-body text-title-md text-light-on-surface mt-1">{admin?.username}</div>
          </div>
          <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
            <div className="font-mono text-mono-sm text-light-secondary uppercase">Google OAuth</div>
            <div className="font-body text-title-md text-light-on-surface mt-1">
              {admin?.has_google_linked ? 'Linked' : 'Not linked yet'}
            </div>
          </div>
          <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
            <div className="font-mono text-mono-sm text-light-secondary uppercase">Last Sign-In</div>
            <div className="font-body text-title-md text-light-on-surface mt-1">
              {admin?.last_login_at ? new Date(admin.last_login_at).toLocaleString() : 'First session'}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
