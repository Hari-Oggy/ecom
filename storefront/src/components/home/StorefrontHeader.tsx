"use client";

import Link from "next/link";
import { useState } from "react";
import type { StorefrontUser } from "@/types/auth";

interface StorefrontHeaderProps {
  siteName: string;
  tagline?: string | null;
  logoUrl?: string | null;
  user: StorefrontUser | null;
  cartCount?: number;
  underMaintenance?: boolean;
  maintenanceMessage?: string | null;
}

const NAV_LINKS = [
  { href: "/collections", label: "All Collections" },
  { href: "/collections?category=sarees", label: "Sarees" },
  { href: "/collections?category=chudithar-sets", label: "Chudithar" },
  { href: "/support", label: "Support" },
];

export function StorefrontHeader({
  siteName,
  tagline,
  logoUrl,
  user,
  cartCount = 0,
  underMaintenance,
  maintenanceMessage,
}: StorefrontHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      {underMaintenance && (
        <div
          role="status"
          className="bg-warning-container border-b border-warning/30 text-on-warning-container px-4 py-2 text-center text-xs font-medium"
        >
          {maintenanceMessage ||
            "We are updating our boutique collections — browsing remains open while checkout is briefly paused."}
        </div>
      )}

      <header className="sticky top-0 z-40 border-b border-outline-variant bg-background/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 h-16 lg:h-[72px] flex items-center justify-between gap-4">
          {/* Brand */}
          <Link href="/" className="inline-flex items-center gap-2.5 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoUrl || "/uploads/lunara_logo.jpg"}
              alt={siteName}
              className="w-10 h-10 rounded-full object-cover border border-champagne-gold"
            />
            <div className="flex flex-col leading-tight">
              <span className="font-display text-xl font-semibold text-primary">
                {siteName}
              </span>
              {tagline && (
                <span className="hidden sm:block text-[11px] text-on-surface-variant">
                  {tagline}
                </span>
              )}
            </div>
          </Link>

          {/* Desktop Primary Nav */}
          <nav className="hidden lg:flex items-center gap-7" aria-label="Primary Navigation">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-on-surface-variant hover:text-primary transition-colors"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Bag & Account Controls */}
          <div className="flex items-center gap-2">
            <Link
              href="/cart"
              aria-label={`Shopping bag${cartCount > 0 ? `, ${cartCount} items` : ""}`}
              className="relative w-10 h-10 rounded-full border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low text-primary flex items-center justify-center transition-colors shrink-0"
            >
              <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-on-primary font-mono text-[10px] font-semibold flex items-center justify-center leading-none">
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              )}
            </Link>

            {user ? (
              <Link
                href="/account"
                aria-label={`Account: ${user.username}`}
                className="inline-flex items-center justify-center sm:justify-start gap-2 w-10 h-10 sm:w-auto sm:h-auto rounded-full border border-champagne-gold bg-surface-container-low hover:bg-surface-container sm:pl-1.5 sm:pr-4 sm:py-1 text-xs font-semibold text-primary transition-colors shrink-0"
              >
                {user.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatar_url}
                    alt=""
                    className="w-7 h-7 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-primary text-on-primary flex items-center justify-center font-display text-xs">
                    {user.username.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline max-w-[110px] truncate">{user.username}</span>
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex items-center justify-center rounded-full border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low px-4 py-2 text-xs font-semibold text-primary transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center justify-center rounded-full bg-primary text-on-primary hover:bg-burgundy-hover px-4 py-2 text-xs font-semibold transition-colors"
                >
                  Join
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-label="Toggle navigation menu"
              className="lg:hidden w-10 h-10 rounded-full border border-outline-variant bg-surface-container-lowest flex items-center justify-center text-primary"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                {menuOpen ? (
                  <>
                    <path d="M18 6 6 18" />
                    <path d="m6 6 12 12" />
                  </>
                ) : (
                  <>
                    <path d="M4 7h16" />
                    <path d="M4 12h16" />
                    <path d="M4 17h16" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        {menuOpen && (
          <nav
            aria-label="Mobile Navigation"
            className="lg:hidden border-t border-outline-variant bg-surface-container-lowest px-5 py-4 flex flex-col gap-2"
          >
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="py-2 text-sm font-medium text-foreground hover:text-primary"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/cart"
              onClick={() => setMenuOpen(false)}
              className="py-2 text-sm font-medium text-foreground hover:text-primary"
            >
              Shopping Bag {cartCount > 0 ? `(${cartCount})` : ""}
            </Link>
            {!user && (
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                className="mt-2 py-2.5 text-center rounded-full border border-outline-variant text-sm font-semibold text-primary"
              >
                Sign In
              </Link>
            )}
          </nav>
        )}
      </header>
    </>
  );
}
