"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { authApi } from "@/lib/authApi";
import { safeLogoUrl, storefrontApi } from "@/lib/storefrontApi";
import type { StorefrontUser } from "@/types/auth";
import type { PublicCategory, PublicStoreConfig } from "@/types/storefront";
import { StorefrontFooter } from "@/components/home/StorefrontFooter";
import { StorefrontHeader } from "@/components/home/StorefrontHeader";

const FALLBACK_CONFIG: PublicStoreConfig = {
  site_name: "Lunara Fashion",
  store_tagline: null,
  logo_url: "/uploads/lunara_logo.jpg",
  favicon_url: null,
  support_email: null,
  support_phone: null,
  under_maintenance: false,
  maintenance_message: null,
  social_links: [],
};

export interface ShellContext {
  user: StorefrontUser | null;
  cartCount: number;
  config: PublicStoreConfig;
  categories: PublicCategory[];
  refreshCartCount: () => Promise<void>;
  setCartCount: (n: number) => void;
}

interface StorefrontShellProps {
  children: (ctx: ShellContext) => ReactNode;
  onReplayIntro?: () => void;
  activeNav?: "home" | "collections" | "cart" | "account" | "support";
}

export function StorefrontShell({
  children,
  onReplayIntro,
  activeNav,
}: StorefrontShellProps) {
  const [user, setUser] = useState<StorefrontUser | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [config, setConfig] = useState<PublicStoreConfig>(FALLBACK_CONFIG);
  const [categories, setCategories] = useState<PublicCategory[]>([]);

  const refreshCartCount = useCallback(async () => {
    const res = await storefrontApi.getCart();
    if (res.ok && res.data) {
      setCartCount(res.data.item_count);
    } else if (res.status === 401) {
      setCartCount(0);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void authApi.me().then((res) => {
      if (!active) return;
      if (res.ok && res.data.user) {
        setUser(res.data.user);
        void storefrontApi.getCart().then((c) => {
          if (active && c.ok && c.data) setCartCount(c.data.item_count);
        });
      }
    });
    void storefrontApi.getHome().then((d) => {
      if (!active || !d) return;
      setConfig({ ...d.config, logo_url: safeLogoUrl(d.config.logo_url) });
      setCategories(d.categories);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <StorefrontHeader
        siteName={config.site_name}
        tagline={config.store_tagline}
        logoUrl={config.logo_url}
        user={user}
        cartCount={cartCount}
        underMaintenance={config.under_maintenance}
        maintenanceMessage={config.maintenance_message}
      />

      <main className="flex-1">
        {children({ user, cartCount, config, categories, refreshCartCount, setCartCount })}
      </main>

      <StorefrontFooter config={config} categories={categories} onReplayIntro={onReplayIntro} />

      {/* Mobile Sticky Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 border-t border-outline-variant bg-background/95 backdrop-blur-md grid grid-cols-4 items-center text-[11px] font-semibold"
      >
        <Link
          href="/"
          className={`flex flex-col items-center gap-0.5 ${
            activeNav === "home" ? "text-primary" : "text-on-surface-variant"
          }`}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" />
          </svg>
          <span>Home</span>
        </Link>
        <Link
          href="/collections"
          className={`flex flex-col items-center gap-0.5 ${
            activeNav === "collections" ? "text-primary" : "text-on-surface-variant"
          }`}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <rect x="14" y="14" width="7" height="7" rx="1" />
          </svg>
          <span>Shop</span>
        </Link>
        <Link
          href="/cart"
          className={`relative flex flex-col items-center gap-0.5 ${
            activeNav === "cart" ? "text-primary" : "text-on-surface-variant"
          }`}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
            <path d="M3 6h18" />
          </svg>
          <span>Bag{cartCount > 0 ? ` (${cartCount})` : ""}</span>
        </Link>
        <Link
          href={user ? "/account" : "/login"}
          className={`flex flex-col items-center gap-0.5 ${
            activeNav === "account" ? "text-primary" : "text-on-surface-variant"
          }`}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0" />
          </svg>
          <span>{user ? "Account" : "Sign In"}</span>
        </Link>
      </nav>
    </div>
  );
}
