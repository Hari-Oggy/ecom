"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { authApi } from "@/lib/authApi";
import { safeLogoUrl, storefrontApi } from "@/lib/storefrontApi";
import type { StorefrontUser } from "@/types/auth";
import type { StorefrontHomeData } from "@/types/storefront";
import { ProductCard } from "@/components/shared/ProductCard";
import { BulkEnquirySection } from "./BulkEnquirySection";
import { HeroBannerCarousel } from "./HeroBannerCarousel";
import { LogoIntroOverlay } from "./LogoIntroOverlay";
import { StorefrontFooter } from "./StorefrontFooter";
import { StorefrontHeader } from "./StorefrontHeader";

const EMPTY_CONFIG = {
  site_name: "Lunara Fashion",
  store_tagline: null as string | null,
  logo_url: "/uploads/lunara_logo.jpg",
  favicon_url: null as string | null,
  support_email: null as string | null,
  support_phone: null as string | null,
  under_maintenance: false,
  maintenance_message: null as string | null,
  social_links: [],
};

function Stars({ rating }: { rating: number }) {
  const full = Math.round(rating);
  return (
    <span className="inline-flex items-center gap-0.5 text-champagne-gold" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} className="w-3.5 h-3.5" viewBox="0 0 24 24" fill={n <= full ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.27 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2Z" />
        </svg>
      ))}
    </span>
  );
}

export function HomeStorefront() {
  const router = useRouter();
  const [data, setData] = useState<StorefrontHomeData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [user, setUser] = useState<StorefrontUser | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [activeFabric, setActiveFabric] = useState("ALL");
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [replaySignal, setReplaySignal] = useState(0);

  useEffect(() => {
    let active = true;
    void storefrontApi.getHome().then((d) => {
      if (!active) return;
      if (d) {
        setData(d);
        setLoadError(false);
      } else {
        setLoadError(true);
      }
      setIsLoading(false);
    });
    void authApi.me().then((res) => {
      if (!active || !res.ok || !res.data.user) return;
      setUser(res.data.user);
      void storefrontApi.getCart().then((c) => {
        if (active && c.ok && c.data) setCartCount(c.data.item_count);
      });
      void storefrontApi.getWishlist().then((w) => {
        if (active && w.ok && w.data) {
          setWishlistIds(new Set(w.data.items.map((i) => i.id)));
        }
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleWishlist = async (productId: string) => {
    if (!user) {
      router.push("/login?next=/");
      return;
    }
    const isSaved = wishlistIds.has(productId);
    const res = isSaved
      ? await storefrontApi.removeFromWishlist(productId)
      : await storefrontApi.addToWishlist(productId);
    if (res.ok && res.data) {
      setWishlistIds(new Set(res.data.items.map((i) => i.id)));
    }
  };

  const config = useMemo(() => {
    const raw = data?.config ?? EMPTY_CONFIG;
    return { ...raw, logo_url: safeLogoUrl(raw.logo_url) };
  }, [data]);

  const liveBanners = useMemo(() => data?.banners ?? [], [data]);
  const dbCategories = useMemo(() => data?.categories ?? [], [data]);
  const dbFabrics = useMemo(() => data?.fabric_types ?? [], [data]);
  const dbProducts = useMemo(() => data?.featured_products ?? [], [data]);
  const dbReviews = useMemo(() => data?.reviews ?? [], [data]);

  const sareeProducts = useMemo(
    () =>
      dbProducts.filter(
        (p) =>
          p.category_slug === "sarees" ||
          p.name.toLowerCase().includes("saree"),
      ),
    [dbProducts],
  );

  const chuditharProducts = useMemo(
    () =>
      dbProducts.filter(
        (p) =>
          p.category_slug === "chudithar-sets" ||
          p.name.toLowerCase().includes("chudithar") ||
          p.name.toLowerCase().includes("churidar"),
      ),
    [dbProducts],
  );

  const fabricPills = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of dbFabrics) map.set(f.name.trim().toLowerCase(), f.name.trim());
    for (const p of dbProducts) {
      if (p.fabric_type?.trim()) {
        const key = p.fabric_type.trim().toLowerCase();
        if (!map.has(key)) map.set(key, p.fabric_type.trim());
      }
    }
    return Array.from(map.values());
  }, [dbFabrics, dbProducts]);

  const catalogCards = useMemo(() => {
    return dbProducts.filter((p) => {
      const fabricOk =
        activeFabric === "ALL" ||
        (p.fabric_type?.trim().toLowerCase().includes(activeFabric.trim().toLowerCase()) ??
          false);
      const categoryOk = activeCategory === "ALL" || p.category_slug === activeCategory;
      return fabricOk && categoryOk;
    });
  }, [dbProducts, activeFabric, activeCategory]);

  const hasActiveFilters = activeFabric !== "ALL" || activeCategory !== "ALL";
  const activeCategoryLabel =
    activeCategory === "ALL"
      ? null
      : (dbCategories.find((c) => c.slug === activeCategory)?.title ?? activeCategory);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <LogoIntroOverlay
        siteName={config.site_name}
        tagline={config.store_tagline}
        logoUrl={config.logo_url}
        replaySignal={replaySignal}
      />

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
        {/* 1. Hero Banner Carousel (100% live DB banners) */}
        <HeroBannerCarousel
          liveBanners={liveBanners}
          siteName={config.site_name}
          storeTagline={config.store_tagline}
          isLoading={isLoading}
        />

        {loadError && (
          <div
            role="alert"
            className="bg-error-container border-b border-error/30 text-on-error-container px-5 py-3 text-center text-sm"
          >
            Unable to reach the live storefront catalog right now. Please refresh in a moment.
          </div>
        )}

        {/* 2. Boutique Trust Strip */}
        <section
          aria-label="Boutique guarantees"
          className="border-b border-outline-variant bg-surface-container-low"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-5 grid grid-cols-2 lg:grid-cols-4 gap-4 text-center sm:text-left">
            {[
              { title: "Handloom Authentic", desc: "Direct artisan loom sourcing" },
              { title: "Exact Cut-Length Panna", desc: "Measured length × width per piece" },
              { title: "India Post & Courier", desc: "Tracked parcels pan-India" },
              { title: "Verified UPI & Payments", desc: "Secure checkout & receipt proof" },
            ].map((item) => (
              <div key={item.title} className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-primary tracking-wide">
                  {item.title}
                </span>
                <span className="text-xs text-on-surface-variant">{item.desc}</span>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Shop by Collection (Live PostgreSQL Categories incl. Sarees & Chudithar) */}
        <section
          id="collections"
          className="scroll-mt-20 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-16 flex flex-col gap-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-xs uppercase tracking-widest text-secondary">
                {dbCategories.length > 0 ? `${dbCategories.length} Live Collection(s)` : "Collections"}
              </span>
              <h2 className="font-headline text-3xl sm:text-[34px] sm:leading-[42px] font-semibold text-primary">
                Shop by Collection
              </h2>
            </div>
            <Link
              href="/collections"
              className="text-sm font-semibold text-primary hover:text-burgundy-hover underline underline-offset-4"
            >
              Browse Full Catalog
            </Link>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div key={idx} className="flex flex-col gap-3 animate-pulse">
                  <div className="aspect-[4/5] rounded-t-full rounded-b-2xl bg-surface-container" />
                  <div className="h-5 w-2/3 mx-auto rounded bg-surface-container" />
                </div>
              ))}
            </div>
          ) : dbCategories.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 sm:gap-5">
              {dbCategories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/collections?category=${encodeURIComponent(cat.slug)}`}
                  className="group text-left flex flex-col gap-3 rounded-t-full rounded-b-2xl focus-visible:outline-primary"
                >
                  <div className="relative aspect-[4/5] w-full rounded-t-full rounded-b-2xl overflow-hidden border border-champagne-gold/60 bg-surface-container shadow-[var(--shadow-bloom)]">
                    {cat.image_video ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={cat.image_video}
                        alt={cat.title}
                        className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-primary/85 to-primary text-on-primary font-display text-4xl">
                        {cat.title.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="text-center px-1">
                    <h3 className="font-headline text-base sm:text-lg font-semibold text-primary group-hover:text-burgundy-hover transition-colors leading-snug">
                      {cat.title}
                    </h3>
                    <p className="text-[11px] text-on-surface-variant line-clamp-1">
                      {cat.product_count} weave(s)
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-champagne-gold bg-surface-container-low p-8 text-center text-sm text-on-surface-variant">
              No active collections published yet.
            </div>
          )}
        </section>

        {/* 4. Dedicated Sarees Showcase */}
        {!isLoading && sareeProducts.length > 0 && (
          <section
            id="sarees"
            className="scroll-mt-20 border-t border-outline-variant bg-surface-container-low/50"
          >
            <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-16 flex flex-col gap-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="font-mono text-xs uppercase tracking-widest text-secondary">
                    Six Yards of Grace
                  </span>
                  <h2 className="font-headline text-3xl sm:text-[34px] font-semibold text-primary">
                    Sarees Collection
                  </h2>
                </div>
                <Link
                  href="/collections?category=sarees"
                  className="rounded-full border border-champagne-gold bg-surface-container-lowest hover:bg-surface-container px-5 py-2 text-xs font-semibold text-primary transition-colors"
                >
                  View All Sarees &rarr;
                </Link>
              </div>
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 gap-6 ${
                  sareeProducts.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"
                }`}
              >
                {sareeProducts.slice(0, 4).map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    wishlisted={wishlistIds.has(p.id)}
                    onToggleWishlist={handleToggleWishlist}
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 5. Dedicated Chudithar & Salwar Sets Showcase */}
        {!isLoading && chuditharProducts.length > 0 && (
          <section
            id="chudithar"
            className="scroll-mt-20 border-t border-outline-variant bg-background"
          >
            <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-16 flex flex-col gap-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="font-mono text-xs uppercase tracking-widest text-secondary">
                    3-Piece Unstitched Sets with Dupatta
                  </span>
                  <h2 className="font-headline text-3xl sm:text-[34px] font-semibold text-primary">
                    Chudithar &amp; Salwar Sets
                  </h2>
                </div>
                <Link
                  href="/collections?category=chudithar-sets"
                  className="rounded-full border border-champagne-gold bg-surface-container-lowest hover:bg-surface-container px-5 py-2 text-xs font-semibold text-primary transition-colors"
                >
                  View All Chudithar &rarr;
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {chuditharProducts.slice(0, 3).map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    wishlisted={wishlistIds.has(p.id)}
                    onToggleWishlist={handleToggleWishlist}
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 6. Browse by Fabric & Weave */}
        <section
          id="by-fabric"
          className="scroll-mt-20 border-y border-outline-variant bg-surface-container-low/70"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-12 flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <span className="font-mono text-xs uppercase tracking-widest text-secondary">
                Touch &amp; Texture
              </span>
              <h2 className="font-headline text-2xl sm:text-3xl font-semibold text-primary">
                Browse by Fabric &amp; Weave
              </h2>
            </div>

            {isLoading ? (
              <div className="flex flex-wrap gap-2.5 animate-pulse" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="h-10 w-28 rounded-full bg-surface-container" />
                ))}
              </div>
            ) : fabricPills.length > 0 ? (
              <div
                className="flex flex-wrap items-center gap-2.5"
                role="group"
                aria-label="Filter catalog by fabric"
              >
                <button
                  type="button"
                  aria-pressed={activeFabric === "ALL"}
                  onClick={() => setActiveFabric("ALL")}
                  className={`min-h-[40px] rounded-full px-5 py-2 text-xs font-semibold border transition-colors ${
                    activeFabric === "ALL"
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface-container-lowest text-foreground border-outline-variant hover:border-dusty-rose"
                  }`}
                >
                  All Weaves
                </button>
                {fabricPills.map((fabric) => {
                  const active = activeFabric.toLowerCase() === fabric.toLowerCase();
                  return (
                    <button
                      key={fabric}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setActiveFabric(active ? "ALL" : fabric)}
                      className={`min-h-[40px] rounded-full px-5 py-2 text-xs font-semibold border transition-colors ${
                        active
                          ? "bg-primary text-on-primary border-primary"
                          : "bg-surface-container-lowest text-foreground border-outline-variant hover:border-dusty-rose"
                      }`}
                    >
                      {fabric}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </section>

        {/* 7. All Live Fabrics & Weaves */}
        <section
          id="trending"
          className="scroll-mt-20 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-16 flex flex-col gap-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-xs uppercase tracking-widest text-secondary">
                {isLoading
                  ? "Loading live catalog…"
                  : `${catalogCards.length} of ${dbProducts.length} Live Piece(s)`}
              </span>
              <h2 className="font-headline text-3xl sm:text-[34px] font-semibold text-primary">
                Trending Fabrics &amp; Weaves
              </h2>
            </div>
            <div className="flex items-center gap-4">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveFabric("ALL");
                    setActiveCategory("ALL");
                  }}
                  className="text-xs font-semibold text-primary underline underline-offset-4"
                >
                  Reset Filter (
                  {[activeCategoryLabel, activeFabric !== "ALL" ? activeFabric : null]
                    .filter(Boolean)
                    .join(" · ")}
                  )
                </button>
              )}
              <Link
                href="/collections"
                className="text-xs font-semibold text-primary underline underline-offset-4"
              >
                Open Full Filter View
              </Link>
            </div>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div
                  key={idx}
                  className="rounded-[18px] border border-outline-variant bg-surface-container-lowest p-3.5 flex flex-col gap-3.5 animate-pulse"
                >
                  <div className="aspect-[4/5] rounded-xl bg-surface-container" />
                  <div className="h-5 w-3/4 rounded bg-surface-container" />
                  <div className="h-10 w-full rounded-full bg-surface-container-low" />
                </div>
              ))}
            </div>
          ) : catalogCards.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {catalogCards.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  wishlisted={wishlistIds.has(product.id)}
                  onToggleWishlist={handleToggleWishlist}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-champagne-gold bg-surface-container-low p-10 text-center flex flex-col items-center gap-3">
              <p className="text-sm text-on-surface-variant">
                {hasActiveFilters
                  ? "No active weaves match the selected filter yet."
                  : "No active products published yet."}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveFabric("ALL");
                    setActiveCategory("ALL");
                  }}
                  className="rounded-full bg-primary text-on-primary px-5 py-2 text-xs font-semibold hover:bg-burgundy-hover transition-colors"
                >
                  Show All Weaves
                </button>
              )}
            </div>
          )}
        </section>

        {/* 8. Atelier Lookbook / Craft Story */}
        <section
          id="lookbook"
          className="scroll-mt-20 border-y border-outline-variant bg-surface-container-low"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6">
              <div className="relative rounded-[24px] overflow-hidden border border-champagne-gold shadow-[var(--shadow-bloom)] aspect-[4/3]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/craft_drape_moment.jpg"
                  alt="Artisan silk drape measured carefully at the Lunara Atelier"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-6 flex flex-col gap-4">
              <span className="font-mono text-xs uppercase tracking-widest text-secondary">
                The Lunara Promise
              </span>
              <h2 className="font-headline text-3xl sm:text-[38px] sm:leading-[46px] font-semibold text-primary text-balance">
                Cut to Your Exact Yardage, Never Compromised
              </h2>
              <p className="text-sm sm:text-base leading-7 text-on-surface-variant">
                Every saree, unstitched Chudithar 3-piece set, and cut-length bolt is inspected by
                hand for zari sheen, selvedge integrity, and colour depth before tissue-wrapped
                dispatch via India Post and trusted couriers.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/collections"
                  className="min-h-[48px] inline-flex items-center justify-center rounded-full bg-primary text-on-primary hover:bg-burgundy-hover px-7 py-3 text-sm font-semibold transition-colors"
                >
                  Shop All Collections
                </Link>
                <Link
                  href="/support"
                  className="min-h-[48px] inline-flex items-center justify-center rounded-full border border-outline-variant bg-surface-container-lowest hover:bg-surface-container px-7 py-3 text-sm font-semibold text-primary transition-colors"
                >
                  Support &amp; Policies
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 9. Customer Love */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-16 flex flex-col gap-8">
          <div className="flex flex-col gap-1.5 text-center max-w-xl mx-auto">
            <span className="font-mono text-xs uppercase tracking-widest text-secondary">
              Verified Voices
            </span>
            <h2 className="font-headline text-3xl sm:text-[34px] font-semibold text-primary">
              Customer Love
            </h2>
          </div>

          {dbReviews.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {dbReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 flex flex-col gap-3 shadow-[var(--shadow-bloom)]"
                >
                  <Stars rating={rev.rating} />
                  <p className="text-sm leading-6 text-foreground flex-1">&ldquo;{rev.comment}&rdquo;</p>
                  <div className="pt-2 border-t border-outline-variant/60 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-primary">{rev.customer_name}</span>
                    {rev.is_verified_purchase && (
                      <span className="rounded-full bg-success-container text-on-success-container px-2 py-0.5 font-semibold">
                        Verified Buyer
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-champagne-gold bg-surface-container-low p-8 text-center text-sm text-on-surface-variant max-w-2xl mx-auto">
              Verified customer reviews approved in the Lunara Admin Console will shine right here
              automatically.
            </div>
          )}
        </section>

        {/* 10. Bulk & Bridal Enquiry */}
        <BulkEnquirySection
          defaultName={user?.username ?? ""}
          defaultEmail={user?.email ?? ""}
        />
      </main>

      <StorefrontFooter
        config={config}
        categories={dbCategories}
        onReplayIntro={() => setReplaySignal((s) => s + 1)}
      />

      {/* Mobile Sticky Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 border-t border-outline-variant bg-background/95 backdrop-blur-md grid grid-cols-4 items-center text-[11px] font-semibold"
      >
        <Link href="/" className="flex flex-col items-center gap-0.5 text-primary">
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" />
          </svg>
          <span>Home</span>
        </Link>
        <Link href="/collections" className="flex flex-col items-center gap-0.5 text-on-surface-variant">
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <rect x="14" y="14" width="7" height="7" rx="1" />
          </svg>
          <span>Shop</span>
        </Link>
        <Link href="/cart" className="flex flex-col items-center gap-0.5 text-on-surface-variant">
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
            <path d="M3 6h18" />
          </svg>
          <span>Bag{cartCount > 0 ? ` (${cartCount})` : ""}</span>
        </Link>
        <Link href={user ? "/account" : "/login"} className="flex flex-col items-center gap-0.5 text-on-surface-variant">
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
