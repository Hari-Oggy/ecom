"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authApi, OAUTH_ERROR_MESSAGES } from "@/lib/authApi";
import { GoogleIcon } from "./AuthIcons";
import { ForgotPasswordFlow } from "./ForgotPasswordFlow";
import { PasswordInput } from "./PasswordInput";

export function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const oauthErrorCode = searchParams.get("oauth_error");
  const nextPath = searchParams.get("next") || "/account";

  const [showForgot, setShowForgot] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    oauthErrorCode
      ? OAUTH_ERROR_MESSAGES[oauthErrorCode] || "Google sign-in failed. Please try again."
      : null,
  );

  if (showForgot) {
    return (
      <ForgotPasswordFlow
        initialEmail={email}
        onBackToSignIn={() => {
          setShowForgot(false);
          setError(null);
        }}
      />
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await authApi.signin(email.trim(), password);
    setBusy(false);
    if (res.ok && res.data.success) {
      const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/account";
      router.push(safeNext);
      router.refresh();
    } else {
      setError(res.data.message || "Invalid email or password.");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Mode Switcher Tabs (Link-backed so /login and /signup are real routes) */}
      <nav
        aria-label="Account access"
        className="grid grid-cols-2 gap-1.5 bg-surface-container-low border border-outline-variant rounded-full p-1"
      >
        <Link
          href="/login"
          aria-current="page"
          className="text-center rounded-full bg-primary text-on-primary py-2.5 text-xs font-semibold tracking-wide"
        >
          Sign In
        </Link>
        <Link
          href="/signup"
          className="text-center rounded-full text-on-surface-variant hover:text-primary py-2.5 text-xs font-semibold tracking-wide transition-colors"
        >
          Create Account
        </Link>
      </nav>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" aria-labelledby="signin-heading">
        <div className="flex flex-col gap-1">
          <h2
            id="signin-heading"
            className="font-headline text-[34px] leading-[42px] font-semibold tracking-tight text-primary"
          >
            Welcome Back
          </h2>
          <p className="text-sm leading-6 text-on-surface-variant">
            Sign in to view your orders, saved addresses, and wishlists.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-error-container border border-error/30 px-4 py-3 text-sm text-on-error-container"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="si-email" className="text-xs font-semibold tracking-wide text-primary">
            Email Address <span aria-hidden="true">*</span>
          </label>
          <input
            id="si-email"
            name="email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            enterKeyHint="next"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            placeholder="you@example.com"
            className="w-full min-h-[48px] rounded-full bg-surface-container-lowest border border-outline-variant px-4 py-3 text-foreground placeholder:text-on-surface-variant/70 transition-colors focus:border-primary"
          />
        </div>

        <PasswordInput
          id="si-password"
          name="password"
          label="Password"
          autoComplete="current-password"
          enterKeyHint="done"
          required
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setError(null);
          }}
          placeholder="Enter your password"
          rightSlot={
            <button
              type="button"
              onClick={() => setShowForgot(true)}
              className="text-xs font-semibold text-primary hover:text-burgundy-hover underline underline-offset-4"
            >
              Forgot password?
            </button>
          }
        />

        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[48px] rounded-full bg-primary text-on-primary py-3.5 text-sm font-semibold hover:bg-burgundy-hover transition-colors shadow-[var(--shadow-bloom)] disabled:opacity-60"
        >
          {busy ? "Signing In..." : "Sign In to Lunara"}
        </button>

        <div className="flex items-center gap-3 my-1" aria-hidden="true">
          <span className="flex-1 h-px bg-outline-variant" />
          <span className="text-xs font-semibold text-on-surface-variant tracking-wider">OR</span>
          <span className="flex-1 h-px bg-outline-variant" />
        </div>

        <a
          href={authApi.googleOAuthUrl(nextPath)}
          className="w-full min-h-[48px] rounded-full bg-surface-container-low border border-outline-variant text-primary py-3 text-sm font-semibold hover:bg-surface-container transition-colors inline-flex items-center justify-center gap-2.5"
        >
          <GoogleIcon />
          <span>Continue with Google</span>
        </a>
      </form>
    </div>
  );
}
