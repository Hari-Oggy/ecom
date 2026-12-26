import Link from "next/link";
import type { ReactNode } from "react";

interface AuthEditorialShellProps {
  children: ReactNode;
  heroImage?: string;
  heroAlt?: string;
  badge?: string;
  headline?: string;
  description?: string;
}

export function AuthEditorialShell({
  children,
  heroImage = "/images/hero_rose_chanderi.jpg",
  heroAlt = "Woman draped in Lunara rose Chanderi silk",
  badge = "Boutique Member Atelier",
  headline = "Save Your Favourite Weaves & Track Every Cut",
  description = "Enjoy express India Post tracking, saved tailoring measurements, and early previews of festive Banarasi editions.",
}: AuthEditorialShellProps) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background text-foreground">
      {/* Left Lookbook Visual Panel (Desktop 6 cols, compact banner on Mobile) */}
      <aside className="lg:col-span-6 relative overflow-hidden bg-primary flex flex-col justify-between p-6 sm:p-10 lg:p-12 text-on-primary min-h-[220px] lg:min-h-screen">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={heroImage}
          alt={heroAlt}
          className="absolute inset-0 w-full h-full object-cover object-[74%_15%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-scrim/90 via-primary/50 to-scrim/60"
        />

        <Link
          href="/"
          className="relative z-10 inline-flex items-center gap-3 self-start group focus-visible:outline-white"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/uploads/lunara_logo.jpg"
            alt="Lunara Fashion"
            className="w-11 h-11 lg:w-12 lg:h-12 rounded-full object-cover border border-champagne-gold transition-transform duration-200 group-hover:scale-105"
          />
          <div className="flex flex-col">
            <span className="font-display text-2xl font-semibold leading-tight tracking-tight text-on-primary">
              Lunara
            </span>
            <span className="text-xs font-medium tracking-wide text-inverse-on-surface/90">
              Woven Elegance, Cut For You
            </span>
          </div>
        </Link>

        <div className="relative z-10 hidden lg:flex flex-col gap-3 max-w-md lunara-enter">
          <span className="rounded-full bg-surface-container-lowest/92 text-primary border border-champagne-gold px-4 py-1 text-xs font-semibold tracking-wide self-start">
            {badge}
          </span>
          <h1 className="font-display text-[40px] leading-[48px] font-semibold tracking-tight text-on-primary text-balance">
            {headline}
          </h1>
          <p className="text-sm leading-6 text-inverse-on-surface/90">{description}</p>
        </div>
      </aside>

      {/* Right Auth Form Panel */}
      <main className="lg:col-span-6 flex items-center justify-center px-5 py-8 sm:px-10 lg:p-12 bg-background">
        <div className="w-full max-w-md flex flex-col gap-6 lunara-enter">
          {children}
          <p className="text-xs leading-5 text-on-surface-variant text-center">
            Protected by private boutique encryption. We never share your measurements or contact
            details.
          </p>
        </div>
      </main>
    </div>
  );
}
