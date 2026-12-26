"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authApi } from "@/lib/authApi";
import { GoogleIcon } from "./AuthIcons";
import { PasswordInput } from "./PasswordInput";

const PREFERENCES = ["FEMALE", "MALE", "OTHER"] as const;

export function SignUpForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<(typeof PREFERENCES)[number]>("FEMALE");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasNum = /\d/.test(password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!hasLen || !hasUpper || !hasNum) {
      setError("Password must be 8+ characters with at least 1 uppercase letter and 1 number.");
      return;
    }

    setBusy(true);
    const res = await authApi.signup({
      username: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim() || undefined,
      gender,
      password,
    });
    setBusy(false);

    if (res.ok && res.data.success) {
      router.push("/account");
      router.refresh();
    } else {
      setError(res.data.message || "Could not create your account.");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <nav
        aria-label="Account access"
        className="grid grid-cols-2 gap-1.5 bg-surface-container-low border border-outline-variant rounded-full p-1"
      >
        <Link
          href="/login"
          className="text-center rounded-full text-on-surface-variant hover:text-primary py-2.5 text-xs font-semibold tracking-wide transition-colors"
        >
          Sign In
        </Link>
        <Link
          href="/signup"
          aria-current="page"
          className="text-center rounded-full bg-primary text-on-primary py-2.5 text-xs font-semibold tracking-wide"
        >
          Create Account
        </Link>
      </nav>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" aria-labelledby="signup-heading">
        <div className="flex flex-col gap-1">
          <h2
            id="signup-heading"
            className="font-headline text-[34px] leading-[42px] font-semibold tracking-tight text-primary"
          >
            Join Lunara Atelier
          </h2>
          <p className="text-sm leading-6 text-on-surface-variant">
            Create your boutique profile in seconds for saved measurements and faster checkout.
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
          <label htmlFor="su-name" className="text-xs font-semibold tracking-wide text-primary">
            Full Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="su-name"
            name="full-name"
            type="text"
            autoComplete="name"
            enterKeyHint="next"
            required
            minLength={2}
            maxLength={80}
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setError(null);
            }}
            placeholder="Ananya Deshmukh"
            className="w-full min-h-[48px] rounded-full bg-surface-container-lowest border border-outline-variant px-4 py-3 text-foreground placeholder:text-on-surface-variant/70 focus:border-primary"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="su-email" className="text-xs font-semibold tracking-wide text-primary">
            Email Address <span aria-hidden="true">*</span>
          </label>
          <input
            id="su-email"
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
            className="w-full min-h-[48px] rounded-full bg-surface-container-lowest border border-outline-variant px-4 py-3 text-foreground placeholder:text-on-surface-variant/70 focus:border-primary"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="su-phone" className="text-xs font-semibold tracking-wide text-primary">
            Mobile Number (optional)
          </label>
          <input
            id="su-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            enterKeyHint="next"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            className="w-full min-h-[48px] rounded-full bg-surface-container-lowest border border-outline-variant px-4 py-3 text-foreground placeholder:text-on-surface-variant/70 focus:border-primary"
          />
        </div>

        {/* Accessible native radio pills in fieldset/legend */}
        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-xs font-semibold tracking-wide text-primary mb-1.5">
            Style Preference
          </legend>
          <div className="flex flex-wrap items-center gap-2">
            {PREFERENCES.map((pref) => {
              const active = gender === pref;
              return (
                <label
                  key={pref}
                  className={`cursor-pointer rounded-full px-4 py-2 text-xs font-semibold tracking-wide border transition-colors ${
                    active
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface-container-low text-foreground border-outline-variant hover:border-dusty-rose"
                  }`}
                >
                  <input
                    type="radio"
                    name="gender"
                    value={pref}
                    checked={active}
                    onChange={() => setGender(pref)}
                    className="sr-only"
                  />
                  {pref}
                </label>
              );
            })}
          </div>
        </fieldset>

        <PasswordInput
          id="su-password"
          name="new-password"
          label="Password"
          autoComplete="new-password"
          minLength={8}
          enterKeyHint="done"
          required
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setError(null);
          }}
          placeholder="Create a strong password"
          hint="8+ characters with at least one uppercase letter and one number."
        />

        {password.length > 0 && (
          <div className="flex items-center gap-3 text-xs px-1">
            {[
              { ok: hasLen, label: "8+ chars" },
              { ok: hasUpper, label: "Uppercase" },
              { ok: hasNum, label: "Number" },
            ].map((r) => (
              <span
                key={r.label}
                className={`inline-flex items-center gap-1 ${
                  r.ok ? "text-on-success-container font-semibold" : "text-on-surface-variant"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${r.ok ? "bg-success" : "bg-outline-variant"}`}
                  aria-hidden="true"
                />
                {r.label}
              </span>
            ))}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[48px] rounded-full bg-primary text-on-primary py-3.5 text-sm font-semibold hover:bg-burgundy-hover transition-colors shadow-[var(--shadow-bloom)] disabled:opacity-60"
        >
          {busy ? "Creating Account..." : "Create Account"}
        </button>

        <div className="flex items-center gap-3 my-1" aria-hidden="true">
          <span className="flex-1 h-px bg-outline-variant" />
          <span className="text-xs font-semibold text-on-surface-variant tracking-wider">OR</span>
          <span className="flex-1 h-px bg-outline-variant" />
        </div>

        <a
          href={authApi.googleOAuthUrl("/account")}
          className="w-full min-h-[48px] rounded-full bg-surface-container-low border border-outline-variant text-primary py-3 text-sm font-semibold hover:bg-surface-container transition-colors inline-flex items-center justify-center gap-2.5"
        >
          <GoogleIcon />
          <span>Continue with Google</span>
        </a>
      </form>
    </div>
  );
}
