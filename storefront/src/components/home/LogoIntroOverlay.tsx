"use client";

import { useEffect, useState } from "react";

interface LogoIntroOverlayProps {
  siteName?: string;
  tagline?: string | null;
  logoUrl?: string | null;
  replaySignal?: number;
}

const SESSION_KEY = "lunara_intro_seen_v1";

export function LogoIntroOverlay({
  siteName = "Lunara",
  tagline = "Woven Elegance, Cut For You",
  logoUrl = "/uploads/lunara_logo.jpg",
  replaySignal = 0,
}: LogoIntroOverlayProps) {
  const [phase, setPhase] = useState<"hidden" | "veil" | "lifting">("hidden");
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced && replaySignal === 0) return;

    if (replaySignal === 0) {
      try {
        if (window.sessionStorage.getItem(SESSION_KEY) === "1") return;
        window.sessionStorage.setItem(SESSION_KEY, "1");
      } catch {
        // Ignore storage errors (private mode, blocked storage)
      }
    }

    const startTimer = window.setTimeout(() => {
      setRunId((n) => n + 1);
      setPhase("veil");
    }, 0);
    const liftTimer = window.setTimeout(() => {
      setPhase("lifting");
    }, 1950);
    const hideTimer = window.setTimeout(() => {
      setPhase("hidden");
    }, 2480);

    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(liftTimer);
      window.clearTimeout(hideTimer);
    };
  }, [replaySignal]);

  if (phase === "hidden") return null;

  return (
    <div
      key={runId}
      role="dialog"
      aria-label={`${siteName} animated welcome`}
      className={`fixed inset-0 z-[100] bg-surface-container-low flex flex-col items-center justify-center p-6 ${
        phase === "lifting" ? "lunara-curtain-lift pointer-events-none" : ""
      }`}
    >
      {/* Persistent Skip Intro pill (top-right) */}
      <button
        type="button"
        onClick={() => setPhase("hidden")}
        className="fixed top-5 right-5 z-10 min-h-[40px] rounded-full bg-surface-container-lowest/95 border border-outline-variant px-4 py-2 text-xs font-semibold text-primary hover:bg-surface-container transition-colors shadow-[var(--shadow-bloom)]"
      >
        Skip Intro
      </button>

      {/* Subtle ambient silk radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(198,159,99,0.14)_0%,rgba(253,241,244,0)_62%)]"
      />

      <div className="relative flex flex-col items-center gap-6">
        {/* Emblem + champagne-gold SVG stroke-dashoffset ring draw */}
        <div className="relative w-36 h-36 sm:w-44 sm:h-44 flex items-center justify-center">
          <svg
            className="absolute inset-0 w-full h-full"
            viewBox="0 0 128 128"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="64"
              cy="64"
              r="58"
              stroke="#E6D2D7"
              strokeWidth="1"
            />
            <circle
              className="lunara-ring-draw"
              cx="64"
              cy="64"
              r="58"
              stroke="#C69F63"
              strokeWidth="1.85"
              strokeLinecap="round"
            />
          </svg>
          <div className="lunara-logo-bloom w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden border border-champagne-gold bg-surface-container-lowest shadow-[var(--shadow-bloom)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoUrl || "/uploads/lunara_logo.jpg"}
              alt={siteName}
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Serif wordmark + tagline reveal */}
        <div className="lunara-tagline-reveal flex flex-col items-center gap-1.5 text-center">
          <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-secondary">
            Boutique Handloom Atelier
          </span>
          <p className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-primary">
            {siteName}
          </p>
          <p className="text-sm sm:text-base text-on-surface-variant">
            {tagline || "Woven Elegance, Cut For You"}
          </p>
        </div>
      </div>
    </div>
  );
}
