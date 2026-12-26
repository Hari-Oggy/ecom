import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { adminAuthApi } from '../api/adminAuth';
import { EditorialReelPanel } from '../components/EditorialReelPanel';
import { ForgotPasswordFlow } from '../components/ForgotPasswordFlow';
// import { RecaptchaV2 } from '../components/RecaptchaV2';
import { useAuthStore } from '../store/useAuthStore';

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_denied: 'Google sign-in was canceled before completion.',
  invalid_state: 'OAuth security check failed. Please try signing in again.',
  token_exchange_failed: 'Could not complete token exchange with Google. Check OAuth credentials.',
  userinfo_failed: 'Failed to retrieve profile details from Google.',
  unverified_email: 'Your Google account email is not verified.',
  not_authorized: 'This Google account is not registered in super_admins. Contact the store owner.',
  server_error: 'A server error occurred while verifying your Google account.',
  session_error: 'Could not create your admin session.',
};

// --- Google reCAPTCHA v2 Site Key (uncomment when enabling reCAPTCHA v2) ---
// const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY ?? '';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    admin,
    checkedSession,
    checkSession,
    loading,
    authView,
    banner,
    setAuthView,
    setBanner,
    setResetIdentifier,
    login,
  } = useAuthStore();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});

  // --- Google reCAPTCHA v2 state (uncomment when enabling reCAPTCHA v2) ---
  // const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
  // const [recaptchaResetSignal, setRecaptchaResetSignal] = useState(0);

  const identifierRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!checkedSession) {
      void checkSession();
    }
  }, [checkedSession, checkSession]);

  useEffect(() => {
    if (checkedSession && admin) {
      navigate('/dashboard', { replace: true });
    }
  }, [checkedSession, admin, navigate]);

  useEffect(() => {
    const oauthErr = searchParams.get('oauth_error');
    if (!oauthErr) return;
    setBanner({
      kind: 'error',
      title: 'Google Sign-In Rejected',
      text: OAUTH_ERROR_MESSAGES[oauthErr] ?? 'Google authentication failed. Please try again.',
    });
    const next = new URLSearchParams(searchParams);
    next.delete('oauth_error');
    setSearchParams(next, { replace: true });
  }, [searchParams, setBanner, setSearchParams]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedIdentifier = identifier.trim();
    const nextErrors: { identifier?: string; password?: string } = {};

    if (!trimmedIdentifier) {
      nextErrors.identifier = 'Enter your admin username or email address.';
    }
    if (!password) {
      nextErrors.password = 'Enter your password.';
    }

    if (nextErrors.identifier || nextErrors.password) {
      setFieldErrors(nextErrors);
      if (nextErrors.identifier) identifierRef.current?.focus();
      else passwordRef.current?.focus();
      return;
    }

    // --- Uncomment to require Google reCAPTCHA v2 before submitting ---
    // if (!recaptchaToken) {
    //   setBanner({
    //     kind: 'error',
    //     title: 'Verification Required',
    //     text: 'Please complete the reCAPTCHA challenge before signing in.',
    //   });
    //   return;
    // }

    setFieldErrors({});
    const ok = await login({
      identifier: trimmedIdentifier,
      password,
      remember_me: rememberMe,
      // recaptcha_token: recaptchaToken,
    });

    if (ok) {
      navigate('/dashboard', { replace: true });
    } else {
      // setRecaptchaResetSignal((n) => n + 1);
    }
  };

  const bannerClasses =
    banner?.kind === 'success'
      ? 'bg-light-success-container border-light-success text-light-on-success-container'
      : banner?.kind === 'error'
        ? 'bg-light-error-container border-light-error text-light-on-error-container'
        : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface';

  const bannerIcon =
    banner?.kind === 'success' ? 'check_circle' : banner?.kind === 'error' ? 'error' : 'mail';

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12">
      <EditorialReelPanel />

      <main className="lg:col-span-7 flex items-center justify-center p-gutter-md sm:p-gutter-xl bg-light-surface lg:min-h-screen">
        <div className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
          <header className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm text-light-secondary uppercase">
              Super Admin Access
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              {authView === 'login' ? 'Sign in to Admin Console' : 'Reset Admin Password'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {authView === 'login'
                ? 'Use your operator username or email and password, or continue with your whitelisted Google account.'
                : 'Verify your identity using a one-time HMAC-protected code emailed to your admin address.'}
            </p>
          </header>

          {banner && (
            <div
              role={banner.kind === 'error' ? 'alert' : 'status'}
              aria-live={banner.kind === 'error' ? 'assertive' : 'polite'}
              className={`rounded-md p-gutter-md border flex items-start gap-gutter-sm ${bannerClasses}`}
            >
              <span className="material-symbols-outlined text-title-md shrink-0 mt-0.5" aria-hidden="true">
                {bannerIcon}
              </span>
              <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                <div className="font-body text-label-md">{banner.title}</div>
                <p className="font-body text-body-sm">{banner.text}</p>
              </div>
            </div>
          )}

          {authView === 'login' ? (
            <>
              <form
                method="post"
                action="/api/admin/auth/login"
                onSubmit={handleSubmit}
                noValidate
                className="flex flex-col gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="adminIdentifier" className="font-body text-label-md text-light-on-surface">
                    Username or Email <span aria-hidden="true">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <span
                      className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-3 pointer-events-none"
                      aria-hidden="true"
                    >
                      account_circle
                    </span>
                    <input
                      ref={identifierRef}
                      id="adminIdentifier"
                      name="username"
                      type="text"
                      autoComplete="username"
                      spellCheck={false}
                      autoCorrect="off"
                      autoCapitalize="none"
                      enterKeyHint="next"
                      required
                      aria-invalid={fieldErrors.identifier ? 'true' : 'false'}
                      aria-describedby={fieldErrors.identifier ? 'admin-identifier-error' : undefined}
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (fieldErrors.identifier) {
                          setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
                        }
                      }}
                      placeholder="admin or operator@lunarafashion.in"
                      className="w-full min-h-12 rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-base sm:text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                    />
                  </div>
                  {fieldErrors.identifier && (
                    <p id="admin-identifier-error" className="font-body text-body-sm text-light-error">
                      {fieldErrors.identifier}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <label htmlFor="adminPassword" className="font-body text-label-md text-light-on-surface">
                      Password <span aria-hidden="true">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetIdentifier(identifier.trim());
                        setAuthView('forgot');
                      }}
                      className="font-body text-label-sm text-light-secondary hover:text-light-primary"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative flex items-center">
                    <span
                      className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-3 pointer-events-none"
                      aria-hidden="true"
                    >
                      lock
                    </span>
                    <input
                      ref={passwordRef}
                      id="adminPassword"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      enterKeyHint="done"
                      required
                      aria-invalid={fieldErrors.password ? 'true' : 'false'}
                      aria-describedby={fieldErrors.password ? 'admin-password-error' : undefined}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) {
                          setFieldErrors((prev) => ({ ...prev, password: undefined }));
                        }
                      }}
                      placeholder="Enter your password"
                      className="w-full min-h-12 rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-12 py-gutter-sm font-body text-base sm:text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                    />
                    <button
                      type="button"
                      aria-pressed={showPassword}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 p-1 text-light-on-surface-variant hover:text-light-on-surface"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        {showPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p id="admin-password-error" className="font-body text-body-sm text-light-error">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
                    <input
                      id="rememberSession"
                      name="remember_me"
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-light-outline accent-light-primary focus:ring-light-primary"
                    />
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Keep session active for 7 days
                    </span>
                  </label>
                </div>

                {/* =================================================================
                    Google reCAPTCHA v2 Widget (commented out during initial dev)
                    To enable:
                      1. Set VITE_RECAPTCHA_SITE_KEY in admin/.env.local
                      2. Uncomment the import, RECAPTCHA_SITE_KEY, state, check,
                         and recaptcha_token payload field in this file
                      3. Uncomment verify_recaptcha_v2 in src/handlers/admin_auth.rs
                   ================================================================= */}
                {/* {RECAPTCHA_SITE_KEY && (
                  <RecaptchaV2
                    siteKey={RECAPTCHA_SITE_KEY}
                    onTokenChange={setRecaptchaToken}
                    resetSignal={recaptchaResetSignal}
                  />
                )} */}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-12 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg transition-colors duration-state-change"
                >
                  <span>{loading ? 'Signing In...' : 'Sign In'}</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </form>

              <div className="flex items-center gap-gutter-md" role="separator">
                <div className="h-px flex-1 bg-light-outline-variant" />
                <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">OR</span>
                <div className="h-px flex-1 bg-light-outline-variant" />
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <a
                  href={adminAuthApi.googleLoginUrl()}
                  className="w-full min-h-12 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-body text-label-lg transition-colors duration-state-change"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </a>
                <p className="text-center font-mono text-mono-sm text-light-on-surface-variant">
                  Restricted to whitelisted super_admins operators
                </p>
              </div>
            </>
          ) : (
            <ForgotPasswordFlow />
          )}
        </div>
      </main>
    </div>
  );
}
