import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../store/useAuthStore';

const STEPS = [
  { key: 'request', label: '1. Account' },
  { key: 'otp', label: '2. Verify OTP' },
  { key: 'reset', label: '3. New Password' },
] as const;

function computeStrength(password: string): { score: number; label: string; colorClass: string } {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { score, label: 'Weak', colorClass: 'bg-light-error' };
  if (score <= 3) return { score, label: 'Fair', colorClass: 'bg-light-warning' };
  return { score, label: 'Strong', colorClass: 'bg-light-success' };
}

export function ForgotPasswordFlow() {
  const {
    forgotStep,
    resetIdentifier,
    loading,
    resendCooldown,
    remainingAttempts,
    requestOtp,
    verifyOtp,
    completeReset,
    tickCooldown,
    setForgotStep,
    resetForgotFlow,
    setBanner,
  } = useAuthStore();

  const [identifier, setIdentifier] = useState(resetIdentifier);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string;
    otp?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const identifierRef = useRef<HTMLInputElement | null>(null);
  const otpRef = useRef<HTMLInputElement | null>(null);
  const newPasswordRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [forgotStep]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => tickCooldown(), 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown, tickCooldown]);

  const activeStepIndex =
    forgotStep === 'request' ? 0 : forgotStep === 'otp' ? 1 : forgotStep === 'reset' ? 2 : 3;

  const strength = computeStrength(newPassword);

  const handleRequestSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleaned = identifier.trim();
    if (!cleaned) {
      setFieldErrors({ identifier: 'Enter your admin username or registered email address.' });
      identifierRef.current?.focus();
      return;
    }
    setFieldErrors({});
    const ok = await requestOtp(cleaned);
    if (ok) {
      setOtp('');
    }
  };

  const handleVerifySubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleaned = otp.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setFieldErrors({ otp: 'Enter the exact 6-digit numeric verification code from your email.' });
      otpRef.current?.focus();
      return;
    }
    setFieldErrors({});
    await verifyOtp(cleaned);
  };

  const handleResetSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nextErrors: { newPassword?: string; confirmPassword?: string } = {};
    if (newPassword.length < 8) {
      nextErrors.newPassword = 'Password must be at least 8 characters long.';
    } else if (newPassword.length > 128) {
      nextErrors.newPassword = 'Password must be 128 characters or fewer.';
    }
    if (confirmPassword !== newPassword) {
      nextErrors.confirmPassword = 'Confirmation does not match the new password.';
    }
    if (nextErrors.newPassword || nextErrors.confirmPassword) {
      setFieldErrors(nextErrors);
      if (nextErrors.newPassword) {
        newPasswordRef.current?.focus();
      }
      return;
    }
    setFieldErrors({});
    await completeReset(newPassword);
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      {/* Progress indicator */}
      {forgotStep !== 'done' && (
        <nav aria-label="Password recovery progress">
          <ol className="grid grid-cols-3 gap-gutter-xs">
            {STEPS.map((step, idx) => {
              const isCurrent = idx === activeStepIndex;
              const isCompleted = idx < activeStepIndex;
              return (
                <li
                  key={step.key}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`text-center px-gutter-xs py-1.5 rounded-full font-mono text-mono-sm border transition-colors ${
                    isCurrent
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : isCompleted
                        ? 'bg-light-success-container text-light-on-success-container border-light-success/40'
                        : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
                  }`}
                >
                  {step.label}
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      {forgotStep === 'request' && (
        <form method="post" onSubmit={handleRequestSubmit} noValidate className="flex flex-col gap-gutter-md">
          <div>
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="font-headline text-headline-md text-light-on-surface focus:outline-none"
            >
              Recover Admin Access
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Forgot your email or password? Enter either your admin username or registered email address. We will send a 6-digit OTP to the account&apos;s verified email via Google SMTP.
            </p>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="resetIdentifier" className="font-body text-label-md text-light-on-surface">
              Admin Username or Email <span aria-hidden="true">*</span>
            </label>
            <div className="relative flex items-center">
              <span
                className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-3 pointer-events-none"
                aria-hidden="true"
              >
                person_search
              </span>
              <input
                ref={identifierRef}
                id="resetIdentifier"
                name="identifier"
                type="text"
                autoComplete="username"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="none"
                enterKeyHint="done"
                required
                aria-invalid={fieldErrors.identifier ? 'true' : 'false'}
                aria-describedby={fieldErrors.identifier ? 'reset-identifier-error' : undefined}
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (fieldErrors.identifier) setFieldErrors({});
                }}
                placeholder="e.g. admin or operator@lunarafashion.in"
                className="w-full min-h-12 rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-base sm:text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </div>
            {fieldErrors.identifier && (
              <p id="reset-identifier-error" className="font-body text-body-sm text-light-error">
                {fieldErrors.identifier}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-12 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg transition-colors duration-state-change"
          >
            <span>{loading ? 'Sending Code...' : 'Send Verification Code'}</span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              mail
            </span>
          </button>

          <button
            type="button"
            onClick={resetForgotFlow}
            className="w-full inline-flex items-center justify-center gap-gutter-xs py-gutter-xs font-body text-label-md text-light-secondary hover:text-light-primary"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Sign In</span>
          </button>
        </form>
      )}

      {forgotStep === 'otp' && (
        <form method="post" onSubmit={handleVerifySubmit} noValidate className="flex flex-col gap-gutter-md">
          <div>
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="font-headline text-headline-md text-light-on-surface focus:outline-none"
            >
              Enter 6-Digit Code
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Enter the one-time code sent for{' '}
              <span className="font-mono text-mono-sm text-light-on-surface">{resetIdentifier}</span>. Codes expire after 10 minutes and are verified using HMAC-SHA256.
            </p>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="adminOtpInput" className="font-body text-label-md text-light-on-surface">
              Verification Code <span aria-hidden="true">*</span>
            </label>
            <input
              ref={otpRef}
              id="adminOtpInput"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="\d{6}"
              enterKeyHint="done"
              required
              aria-invalid={fieldErrors.otp ? 'true' : 'false'}
              aria-describedby={fieldErrors.otp ? 'admin-otp-error' : 'admin-otp-hint'}
              value={otp}
              onChange={(e) => {
                const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                setOtp(digitsOnly);
                if (fieldErrors.otp) setFieldErrors({});
              }}
              placeholder="000000"
              className="w-full min-h-14 rounded-md border border-dashed border-light-outline bg-light-surface-container-low px-gutter-md py-gutter-sm text-center font-mono text-headline-lg tracking-[0.65em] text-light-primary focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            />
            <div className="flex items-center justify-between">
              <span id="admin-otp-hint" className="font-mono text-mono-sm text-light-on-surface-variant">
                {remainingAttempts !== null
                  ? `${remainingAttempts}/3 attempt(s) left`
                  : 'Single-use code (max 3 attempts)'}
              </span>
              <button
                type="button"
                disabled={loading || resendCooldown > 0}
                onClick={() => requestOtp(resetIdentifier)}
                className="font-body text-label-sm text-light-secondary hover:text-light-primary disabled:text-light-on-surface-variant disabled:cursor-not-allowed"
              >
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
              </button>
            </div>
            {fieldErrors.otp && (
              <p id="admin-otp-error" className="font-body text-body-sm text-light-error">
                {fieldErrors.otp}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading || remainingAttempts === 0}
            className="w-full min-h-12 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg transition-colors duration-state-change"
          >
            <span>{loading ? 'Verifying...' : 'Verify Code'}</span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              verified_user
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setBanner(null);
              setForgotStep('request');
            }}
            className="w-full inline-flex items-center justify-center gap-gutter-xs py-gutter-xs font-body text-label-md text-light-secondary hover:text-light-primary"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Use a different username or email</span>
          </button>
        </form>
      )}

      {forgotStep === 'reset' && (
        <form method="post" onSubmit={handleResetSubmit} noValidate className="flex flex-col gap-gutter-md">
          <div>
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="font-headline text-headline-md text-light-on-surface focus:outline-none"
            >
              Set New Password
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Updating your password immediately revokes all existing admin sessions across other devices.
            </p>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="newAdminPassword" className="font-body text-label-md text-light-on-surface">
              New Password <span aria-hidden="true">*</span>
            </label>
            <div className="relative flex items-center">
              <span
                className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-3 pointer-events-none"
                aria-hidden="true"
              >
                lock_reset
              </span>
              <input
                ref={newPasswordRef}
                id="newAdminPassword"
                name="new_password"
                type={showNewPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                enterKeyHint="next"
                required
                aria-invalid={fieldErrors.newPassword ? 'true' : 'false'}
                aria-describedby={fieldErrors.newPassword ? 'new-pw-error' : 'new-pw-hint'}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (fieldErrors.newPassword) setFieldErrors((prev) => ({ ...prev, newPassword: undefined }));
                }}
                placeholder="At least 8 characters"
                className="w-full min-h-12 rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-12 py-gutter-sm font-body text-base sm:text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
              <button
                type="button"
                aria-pressed={showNewPassword}
                aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowNewPassword((v) => !v)}
                className="absolute right-3 p-1 text-light-on-surface-variant hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {showNewPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
            {newPassword.length > 0 && (
              <div className="flex items-center gap-gutter-sm pt-1">
                <div className="flex-1 grid grid-cols-5 gap-1" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((bar) => (
                    <div
                      key={bar}
                      className={`h-1.5 rounded-full ${
                        bar <= strength.score ? strength.colorClass : 'bg-light-surface-container-highest'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">{strength.label}</span>
              </div>
            )}
            <span id="new-pw-hint" className="font-body text-body-sm text-light-on-surface-variant">
              Use 8+ characters combining letters, numbers, and symbols.
            </span>
            {fieldErrors.newPassword && (
              <p id="new-pw-error" className="font-body text-body-sm text-light-error">
                {fieldErrors.newPassword}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="confirmAdminPassword" className="font-body text-label-md text-light-on-surface">
              Confirm New Password <span aria-hidden="true">*</span>
            </label>
            <input
              id="confirmAdminPassword"
              name="confirm_password"
              type={showNewPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              enterKeyHint="done"
              required
              aria-invalid={fieldErrors.confirmPassword ? 'true' : 'false'}
              aria-describedby={fieldErrors.confirmPassword ? 'confirm-pw-error' : undefined}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }
              }}
              placeholder="Re-enter your new password"
              className="w-full min-h-12 rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-base sm:text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            />
            {fieldErrors.confirmPassword && (
              <p id="confirm-pw-error" className="font-body text-body-sm text-light-error">
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-12 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg transition-colors duration-state-change"
          >
            <span>{loading ? 'Updating Password...' : 'Reset Password'}</span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              check_circle
            </span>
          </button>
        </form>
      )}

      {forgotStep === 'done' && (
        <div className="flex flex-col gap-gutter-md items-center text-center py-gutter-sm">
          <div className="w-12 h-12 rounded-full bg-light-success-container text-light-on-success-container flex items-center justify-center">
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              task_alt
            </span>
          </div>
          <div>
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="font-headline text-headline-md text-light-on-surface focus:outline-none"
            >
              Password Reset Complete
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              All previous admin sessions have been signed out. You can now sign in with your new password.
            </p>
          </div>
          <button
            type="button"
            onClick={resetForgotFlow}
            className="w-full min-h-12 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-lg transition-colors duration-state-change"
          >
            <span>Return to Sign In</span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
