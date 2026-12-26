import Link from "next/link";
import type { PublicCategory, PublicStoreConfig } from "@/types/storefront";

interface StorefrontFooterProps {
  config: PublicStoreConfig;
  categories: PublicCategory[];
  onReplayIntro?: () => void;
}

export function StorefrontFooter({
  config,
  categories,
  onReplayIntro,
}: StorefrontFooterProps) {
  return (
    <footer className="border-t border-outline-variant bg-surface-container-low text-foreground pb-20 lg:pb-0">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
        {/* Brand Column */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={config.logo_url || "/uploads/lunara_logo.jpg"}
              alt={config.site_name}
              className="w-10 h-10 rounded-full object-cover border border-champagne-gold"
            />
            <span className="font-display text-xl font-semibold text-primary">
              {config.site_name}
            </span>
          </div>
          {config.store_tagline && (
            <p className="text-sm leading-6 text-on-surface-variant">{config.store_tagline}</p>
          )}
          {onReplayIntro && (
            <button
              type="button"
              onClick={onReplayIntro}
              className="self-start rounded-full border border-champagne-gold bg-surface-container-lowest hover:bg-surface-container px-4 py-1.5 text-xs font-semibold text-primary transition-colors mt-1"
            >
              Replay Logo Intro
            </button>
          )}
        </div>

        {/* Collections */}
        <div className="flex flex-col gap-2.5">
          <h3 className="font-headline text-base font-semibold text-primary">Collections</h3>
          <ul className="flex flex-col gap-2 text-sm text-on-surface-variant">
            <li>
              <Link href="/collections" className="hover:text-primary transition-colors">
                All Collections
              </Link>
            </li>
            {categories.length > 0 ? (
              categories.slice(0, 6).map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/collections?category=${encodeURIComponent(c.slug)}`}
                    className="hover:text-primary transition-colors"
                  >
                    {c.title}
                  </Link>
                </li>
              ))
            ) : (
              <li className="text-on-surface-variant/75">No active collections yet</li>
            )}
          </ul>
        </div>

        {/* Support & Policies */}
        <div className="flex flex-col gap-2.5">
          <h3 className="font-headline text-base font-semibold text-primary">
            Support &amp; Policies
          </h3>
          <ul className="flex flex-col gap-2 text-sm text-on-surface-variant">
            <li>
              <Link href="/support" className="hover:text-primary transition-colors">
                Contact &amp; Support
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-primary transition-colors">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-primary transition-colors">
                Terms &amp; Return Policy
              </Link>
            </li>
            <li>
              <Link href="/account" className="hover:text-primary transition-colors">
                My Account &amp; Orders
              </Link>
            </li>
            <li>
              <Link href="/cart" className="hover:text-primary transition-colors">
                Shopping Bag
              </Link>
            </li>
            {config.support_email && (
              <li>
                <a
                  href={`mailto:${config.support_email}`}
                  className="hover:text-primary transition-colors"
                >
                  {config.support_email}
                </a>
              </li>
            )}
            {config.support_phone && (
              <li className="font-mono text-xs">{config.support_phone}</li>
            )}
          </ul>
        </div>

        {/* Join the Atelier Letter */}
        <div className="flex flex-col gap-3">
          <h3 className="font-headline text-base font-semibold text-primary">
            Join the Atelier Letter
          </h3>
          <p className="text-sm leading-6 text-on-surface-variant">
            Create a member profile to track orders, save favourites, and manage delivery addresses.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/signup"
              className="rounded-full bg-primary text-on-primary hover:bg-burgundy-hover px-5 py-2.5 text-xs font-semibold transition-colors"
            >
              Join Lunara
            </Link>
            <Link
              href="/login"
              className="rounded-full border border-outline-variant bg-surface-container-lowest hover:bg-surface-container px-5 py-2.5 text-xs font-semibold text-primary transition-colors"
            >
              Sign In
            </Link>
          </div>
          {config.social_links.length > 0 && (
            <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold text-secondary">
              {config.social_links.map((s) => (
                <a
                  key={`${s.platform}-${s.url}`}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-primary underline underline-offset-4"
                >
                  {s.platform}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-outline-variant/80">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-5 flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
          <span>&copy; 2026 {config.site_name}. All rights reserved.</span>
          <span>Express India Post &amp; Courier Tracked &bull; Handloom Authentic</span>
        </div>
      </div>
    </footer>
  );
}
