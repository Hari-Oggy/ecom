"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { authApi } from "@/lib/authApi";
import { ArrowLeftIcon, CheckCircleIcon } from "./AuthIcons";
import { PasswordInput } from "./PasswordInput";

interface ForgotPasswordFlowProps {
  initialEmail?: string;
  onBackToSignIn: () => void;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "your inbox";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export function ForgotPasswordFlow({
  initialEmail = "",
  onBackToSignIn,
}: ForgotPasswordFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);

  const stepHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    stepHeadingRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const hasLen = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasNum = /\d/.test(newPassword);
  const matches = newPassword.length > 0 && newPassword === confirmPassword;
  const passedCount = [hasLen, hasUpper, hasNum].filter(Boolean).length;

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    setBusy(true);
    const res = await authApi.forgotPassword(trimmed);
    setBusy(false);
    if (res.ok && res.data.success) {
      setEmail(trimmed);
      setOtp("");
      setRemainingAttempts(3);
      setCooldown(res.data.cooldown_seconds || 60);
      setNotice(res.data.message);
      setStep(2);
    } else {
      setError(res.data.message || "Could not send verification code.");
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || busy) return;
    setError(null);
    setBusy(true);
    const res = await authApi.forgotPassword(email.trim().toLowerCase());
    setBusy(false);
    if (res.ok) {
      setOtp("");
      setRemainingAttempts(3);
      setCooldown(res.data.cooldown_seconds || 60);
      setNotice("If eligible, a fresh 6-digit code has been sent.");
    } else {
      setError(res.data.message || "Please wait before requesting another code.");
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanOtp = otp.replace(/\D/g, "").slice(0, 6);
    if (cleanOtp.length !== 6) {
      setError("Please enter all 6 digits of your verification code.");
      return;
    }
    setBusy(true);
    const res = await authApi.verifyOtp(email.trim().toLowerCase(), cleanOtp);
    setBusy(false);
    if (res.ok && res.data.reset_token) {
      setResetToken(res.data.reset_token);
      setNotice(null);
      setStep(3);
    } else {
      if (typeof res.data.remaining_attempts === "number") {
        setRemainingAttempts(res.data.remaining_attempts);
      }
      setError(res.data.message || "Invalid verification code.");
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!hasLen || !hasUpper || !hasNum) {
      setError("Password must be 8+ characters with an uppercase letter and a number.");
      return;
    }
    if (!matches) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    const res = await authApi.resetPassword(resetToken, newPassword);
    setBusy(false);
    if (res.ok && res.data.success) {
      setStep(4);
    } else {
      setError(res.data.message || "Could not update password. Please start again.");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToSignIn}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-burgundy-hover transition-colors"
        >
          <ArrowLeftIcon />
          <span>Back to Sign In</span>
        </button>
        <span
          aria-current="step"
          className="rounded-full bg-surface-container border border-outline-variant px-3 py-1 font-mono text-xs text-primary"
        >
          Step {step} of 4
        </span>
      </div>

      {/* Step 1: Registered Email */}
      {step === 1 && (
        <form onSubmit={handleRequestOtp} className="flex flex-col gap-4" aria-labelledby="fp-h1">
          <div className="flex flex-col gap-1">
            <h2
              id="fp-h1"
              ref={stepHeadingRef}
              tabIndex={-1}
              className="font-headline text-[30px] leading-[38px] font-semibold text-primary outline-none"
            >
              Reset Your Password
            </h2>
            <p className="text-sm leading-6 text-on-surface-variant">
              Enter your registered email address and we will send a 6-digit verification code.
            </p>
          </div>

          {error && (
            <div role="alert" className="rounded-2xl bg-error-container border border-error/30 px-4 py-3 text-sm text-on-error-container">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="fp-email" className="text-xs font-semibold tracking-wide text-primary">
              Registered Email <span aria-hidden="true">*</span>
            </label>
            <input
              id="fp-email"
              name="email"
              type="email"
              required
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="done"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              placeholder="you@example.com"
              className="w-full min-h-[48px] rounded-full bg-surface-container-lowest border border-outline-variant px-4 py-3 text-foreground placeholder:text-on-surface-variant/70 focus:border-primary"
            />
          </div>

          <div className="rounded-2xl bg-surface-container-low border border-outline-variant px-4 py-3 text-xs leading-5 text-on-surface-variant">
            Signed up with Google? Return to Sign In and choose{" "}
            <strong className="text-primary whitespace-nowrap">Continue with Google</strong>.
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] rounded-full bg-primary text-on-primary py-3 text-sm font-semibold hover:bg-burgundy-hover transition-colors disabled:opacity-60"
          >
            {busy ? "Sending Reset Code..." : "Send Reset Code"}
          </button>
        </form>
      )}

      {/* Step 2: Single 6-digit OTP Input (per Modern Web Guidance) */}
      {step === 2 && (
        <form onSubmit={handleVerifyOtp} className="flex flex-col gap-4" aria-labelledby="fp-h2">
          <div className="flex flex-col gap-1">
            <h2
              id="fp-h2"
              ref={stepHeadingRef}
              tabIndex={-1}
              className="font-headline text-[30px] leading-[38px] font-semibold text-primary outline-none"
            >
              Enter Reset Code
            </h2>
            <p className="text-sm leading-6 text-on-surface-variant">
              Enter the 6-digit code sent to{" "}
              <span className="font-mono text-primary">{maskEmail(email)}</span>. Valid for 10
              minutes.
            </p>
          </div>

          {notice && (
            <div role="status" className="rounded-2xl bg-success-container border border-success/30 px-4 py-3 text-xs text-on-success-container">
              {notice}
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-2xl bg-error-container border border-error/30 px-4 py-3 text-sm text-on-error-container">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="fp-otp" className="text-xs font-semibold tracking-wide text-primary">
              6-Digit Verification Code <span aria-hidden="true">*</span>
            </label>
            <input
              id="fp-otp"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="\d{6}"
              enterKeyHint="done"
              required
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                setError(null);
              }}
              placeholder="000000"
              className="w-full min-h-[56px] rounded-2xl bg-surface-container-lowest border border-outline-variant px-4 py-3 text-center font-mono text-2xl font-semibold tracking-[0.55em] text-primary placeholder:text-outline-variant focus:border-primary"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(1);
              }}
              className="font-semibold text-primary hover:underline"
            >
              Change Email
            </button>
            <div className="flex items-center gap-3">
              {remainingAttempts !== null && (
                <span className="font-mono">Left: {remainingAttempts}/3</span>
              )}
              <button
                type="button"
                disabled={cooldown > 0 || busy}
                onClick={handleResend}
                className="font-semibold text-primary hover:underline disabled:text-on-surface-variant disabled:no-underline disabled:cursor-not-allowed"
              >
                {cooldown > 0 ? `Resend (${cooldown}s)` : "Resend Code"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || remainingAttempts === 0}
            className="w-full min-h-[48px] rounded-full bg-primary text-on-primary py-3 text-sm font-semibold hover:bg-burgundy-hover transition-colors disabled:opacity-60"
          >
            {busy ? "Verifying Code..." : "Verify Code"}
          </button>
        </form>
      )}

      {/* Step 3: Create New Password */}
      {step === 3 && (
        <form onSubmit={handleResetPassword} className="flex flex-col gap-4" aria-labelledby="fp-h3">
          <div className="flex flex-col gap-1">
            <h2
              id="fp-h3"
              ref={stepHeadingRef}
              tabIndex={-1}
              className="font-headline text-[30px] leading-[38px] font-semibold text-primary outline-none"
            >
              Create New Password
            </h2>
            <p className="text-sm leading-6 text-on-surface-variant">
              Choose a strong password you haven&rsquo;t used before.
            </p>
          </div>

          {error && (
            <div role="alert" className="rounded-2xl bg-error-container border border-error/30 px-4 py-3 text-sm text-on-error-container">
              {error}
            </div>
          )}

          <PasswordInput
            id="fp-new-password"
            name="new-password"
            label="New Password"
            autoComplete="new-password"
            minLength={8}
            enterKeyHint="next"
            required
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              setError(null);
            }}
            placeholder="Enter new password"
          />

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-on-surface-variant">Password Strength</span>
              <span className="font-semibold text-primary">
                {passedCount === 3 ? "Strong" : passedCount === 2 ? "Fair" : "Weak"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 h-1.5">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`rounded-full transition-colors ${
                    i < passedCount
                      ? passedCount === 3
                        ? "bg-success"
                        : passedCount === 2
                          ? "bg-champagne-gold"
                          : "bg-error"
                      : "bg-outline-variant"
                  }`}
                />
              ))}
            </div>
          </div>

          <PasswordInput
            id="fp-confirm-password"
            name="confirm-password"
            label="Confirm Password"
            autoComplete="new-password"
            enterKeyHint="done"
            required
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              setError(null);
            }}
            placeholder="Re-enter new password"
          />

          <ul className="rounded-2xl bg-surface-container-low border border-outline-variant p-3.5 grid grid-cols-2 gap-2 text-xs">
            {[
              { ok: hasLen, label: "8+ characters" },
              { ok: hasUpper, label: "1 uppercase letter" },
              { ok: hasNum, label: "1 number" },
              { ok: matches, label: "Passwords match" },
            ].map((rule) => (
              <li
                key={rule.label}
                className={`flex items-center gap-1.5 ${
                  rule.ok ? "text-on-success-container font-semibold" : "text-on-surface-variant"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${rule.ok ? "bg-success" : "bg-outline-variant"}`}
                  aria-hidden="true"
                />
                <span>{rule.label}</span>
              </li>
            ))}
          </ul>

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] rounded-full bg-primary text-on-primary py-3 text-sm font-semibold hover:bg-burgundy-hover transition-colors disabled:opacity-60"
          >
            {busy ? "Updating Password..." : "Reset Password"}
          </button>
        </form>
      )}

      {/* Step 4: Success */}
      {step === 4 && (
        <div className="flex flex-col gap-5">
          <div
            role="status"
            className="rounded-2xl bg-success-container border border-success/30 p-6 flex flex-col gap-3"
          >
            <div className="inline-flex items-center gap-1.5 self-start rounded-full bg-surface-container-lowest px-3 py-1 text-xs font-semibold text-on-success-container">
              <CheckCircleIcon className="w-4 h-4 text-success" />
              <span>Password Updated</span>
            </div>
            <h2
              ref={stepHeadingRef}
              tabIndex={-1}
              className="font-headline text-2xl font-semibold text-on-success-container outline-none"
            >
              Your password has been updated
            </h2>
            <p className="text-sm leading-6 text-on-success-container">
              For your security, your previous session has been cleared. Sign in with your new
              password to continue shopping.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToSignIn}
            className="w-full min-h-[48px] rounded-full bg-primary text-on-primary py-3 text-sm font-semibold hover:bg-burgundy-hover transition-colors"
          >
            Back to Sign In
          </button>
        </div>
      )}
    </div>
  );
}
