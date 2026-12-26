"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { storefrontApi } from "@/lib/storefrontApi";
import type { PublicProductDetail } from "@/types/storefront";
import { ProductCard } from "@/components/shared/ProductCard";
import { StorefrontShell } from "@/components/shared/StorefrontShell";

function StarRow({ rating }: { rating: number }) {
  const full = Math.round(rating);
  return (
    <span className="inline-flex items-center gap-0.5 text-champagne-gold" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} className="w-4 h-4" viewBox="0 0 24 24" fill={n <= full ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.27 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2Z" />
        </svg>
      ))}
    </span>
  );
}

export function ProductDetailView({ slug }: { slug: string }) {
  const router = useRouter();
  const [product, setProduct] = useState<PublicProductDetail | null>(null);
  const [loadedSlug, setLoadedSlug] = useState<string>("");
  const loading = loadedSlug !== slug;
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeMediaUrl, setActiveMediaUrl] = useState<string | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [wishlisted, setWishlisted] = useState(false);

  const [adding, setAdding] = useState(false);
  const [bagNotice, setBagNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState("");
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revNotice, setRevNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    void storefrontApi.getProductDetail(slug).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setProduct(res.data);
        setErrorMsg(null);
        setActiveMediaUrl(res.data.image_url);
        const firstInStock =
          res.data.variants.find((v) => v.stock_quantity > 0) ?? res.data.variants[0] ?? null;
        setSelectedVariantId(firstInStock?.id ?? null);
        setQuantity(1);
        void storefrontApi.getWishlist().then((w) => {
          if (active && w.ok && w.data && res.data) {
            setWishlisted(w.data.items.some((i) => i.id === res.data?.id));
          }
        });
      } else {
        setProduct(null);
        setErrorMsg(res.message ?? "Product not found.");
      }
      setLoadedSlug(slug);
    });
    return () => {
      active = false;
    };
  }, [slug]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const items: Array<{ id: string; type: "image" | "video"; url: string; poster?: string }> = [
      { id: "primary", type: "image", url: product.image_url },
    ];
    for (const m of product.media) {
      if (m.url === product.image_url) continue;
      items.push({
        id: m.id,
        type: m.media_type === "video" ? "video" : "image",
        url: m.url,
        poster: m.thumbnail_url ?? undefined,
      });
    }
    return items;
  }, [product]);

  const selectedVariant = useMemo(
    () => product?.variants.find((v) => v.id === selectedVariantId) ?? null,
    [product, selectedVariantId],
  );

  const activeMediaObj = gallery.find((g) => g.url === activeMediaUrl) ?? gallery[0] ?? null;
  const maxStock = selectedVariant
    ? selectedVariant.stock_quantity
    : product && product.variants.length === 0
      ? 20
      : 0;
  const activePriceDisplay = selectedVariant?.price_display ?? product?.sale_price_display ?? "";
  const activeDimensions = selectedVariant?.dimensions_label ?? product?.dimensions_label ?? null;

  return (
    <StorefrontShell activeNav="collections">
      {({ user, setCartCount }) => {
        const handleAddToBag = async () => {
          if (!product) return;
          if (!user) {
            router.push(`/login?next=${encodeURIComponent(`/products/${product.slug}`)}`);
            return;
          }
          if (product.variants.length > 0 && !selectedVariant) {
            setBagNotice({ kind: "err", text: "Please select a colour option first." });
            return;
          }
          setAdding(true);
          setBagNotice(null);
          const res = await storefrontApi.addToCart({
            product_id: product.id,
            variant_id: selectedVariant?.id ?? null,
            quantity,
          });
          setAdding(false);
          if (res.ok && res.data) {
            setCartCount(res.data.item_count);
            setBagNotice({ kind: "ok", text: "Added to your shopping bag!" });
          } else {
            setBagNotice({ kind: "err", text: res.message ?? "Could not add to bag." });
          }
        };

        const handleToggleWishlist = async () => {
          if (!product) return;
          if (!user) {
            router.push(`/login?next=${encodeURIComponent(`/products/${product.slug}`)}`);
            return;
          }
          const res = wishlisted
            ? await storefrontApi.removeFromWishlist(product.id)
            : await storefrontApi.addToWishlist(product.id);
          if (res.ok && res.data) {
            setWishlisted(res.data.items.some((i) => i.id === product.id));
          }
        };

        const handleReviewSubmit = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!product) return;
          if (!user) {
            router.push(`/login?next=${encodeURIComponent(`/products/${product.slug}`)}`);
            return;
          }
          setRevSubmitting(true);
          setRevNotice(null);
          const res = await storefrontApi.submitReview({
            product_id: product.id,
            rating: revRating,
            comment: revComment,
          });
          setRevSubmitting(false);
          if (res.ok) {
            setRevComment("");
            setRevRating(5);
            setRevNotice({
              kind: "ok",
              text: res.data?.message ?? "Review submitted for approval!",
            });
          } else {
            setRevNotice({ kind: "err", text: res.message ?? "Could not submit review." });
          }
        };

        if (loading) {
          return (
            <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-12 animate-pulse grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-6 aspect-[4/5] rounded-2xl bg-surface-container" />
              <div className="lg:col-span-6 flex flex-col gap-4">
                <div className="h-5 w-40 rounded bg-surface-container" />
                <div className="h-10 w-3/4 rounded bg-surface-container" />
                <div className="h-8 w-36 rounded bg-surface-container" />
                <div className="h-24 w-full rounded bg-surface-container-low" />
              </div>
            </div>
          );
        }

        if (errorMsg || !product) {
          return (
            <div className="max-w-3xl mx-auto px-5 py-20 text-center flex flex-col items-center gap-4">
              <h1 className="font-display text-3xl text-primary">Piece Not Found</h1>
              <p className="text-sm text-on-surface-variant">
                {errorMsg ?? "This item may have been archived or moved."}
              </p>
              <Link
                href="/collections"
                className="rounded-full bg-primary text-on-primary px-6 py-2.5 text-sm font-semibold"
              >
                Browse Collections
              </Link>
            </div>
          );
        }

        return (
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-10 flex flex-col gap-16">
            {/* Breadcrumb */}
            <nav aria-label="Breadcrumb" className="text-xs text-on-surface-variant flex flex-wrap items-center gap-2">
              <Link href="/" className="hover:text-primary">Home</Link>
              <span>/</span>
              {product.category_slug && (
                <>
                  <Link
                    href={`/collections?category=${encodeURIComponent(product.category_slug)}`}
                    className="hover:text-primary"
                  >
                    {product.category_title || product.category_slug}
                  </Link>
                  <span>/</span>
                </>
              )}
              <span className="text-primary font-medium">{product.name}</span>
            </nav>

            {/* Main Grid */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              {/* Gallery */}
              <div className="lg:col-span-6 flex flex-col gap-3">
                <div className="relative aspect-[4/5] rounded-[24px] overflow-hidden border border-outline-variant bg-surface-container shadow-[var(--shadow-bloom)]">
                  {activeMediaObj?.type === "video" ? (
                    <video
                      src={activeMediaObj.url}
                      poster={activeMediaObj.poster}
                      controls
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeMediaObj?.url ?? product.image_url}
                      alt={product.name}
                      className="w-full h-full object-cover object-top"
                    />
                  )}
                  {product.discount_percent > 0 && (
                    <span className="absolute top-4 left-4 rounded-full bg-primary text-on-primary px-3 py-1 font-mono text-xs font-semibold">
                      {product.discount_percent}% OFF
                    </span>
                  )}
                </div>

                {gallery.length > 1 && (
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {gallery.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setActiveMediaUrl(m.url)}
                        className={`relative w-20 h-24 rounded-xl overflow-hidden border shrink-0 transition-all ${
                          activeMediaObj?.url === m.url
                            ? "border-primary ring-2 ring-primary/30"
                            : "border-outline-variant opacity-80 hover:opacity-100"
                        }`}
                      >
                        {m.type === "video" ? (
                          <div className="w-full h-full bg-primary text-on-primary flex flex-col items-center justify-center text-[10px] font-semibold">
                            <span>VIDEO</span>
                          </div>
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.url} alt="" className="w-full h-full object-cover object-top" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Details & Purchase Panel */}
              <div className="lg:col-span-6 flex flex-col gap-5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {product.category_title && (
                    <span className="rounded-full bg-surface-container-low border border-champagne-gold px-3 py-0.5 font-semibold text-primary">
                      {product.category_title}
                    </span>
                  )}
                  {product.fabric_type && (
                    <span className="font-mono uppercase tracking-wide text-secondary">
                      {product.fabric_type}
                    </span>
                  )}
                </div>

                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-primary text-balance">
                  {product.name}
                </h1>

                {product.review_count > 0 && product.avg_rating !== null && (
                  <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                    <StarRow rating={product.avg_rating} />
                    <span>
                      {product.avg_rating.toFixed(1)} ({product.review_count} review
                      {product.review_count === 1 ? "" : "s"})
                    </span>
                  </div>
                )}

                <div className="flex items-baseline gap-3 pt-1">
                  <span className="font-mono text-3xl font-semibold text-primary tabular-nums">
                    {activePriceDisplay}
                  </span>
                  {product.mrp > (selectedVariant?.price ?? product.sale_price) && (
                    <span className="font-mono text-base text-on-surface-variant line-through tabular-nums">
                      {product.mrp_display}
                    </span>
                  )}
                  <span className="text-xs text-on-surface-variant">incl. taxes</span>
                </div>

                {activeDimensions && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-on-surface-variant">Cut Dimensions (L × W):</span>
                    <span className="font-mono font-semibold text-primary bg-surface-container-low px-2.5 py-1 rounded-lg border border-outline-variant">
                      {activeDimensions}
                    </span>
                    {selectedVariant?.sku && (
                      <span className="font-mono text-on-surface-variant">
                        SKU: {selectedVariant.sku}
                      </span>
                    )}
                  </div>
                )}

                {/* Colour / Variant Swatch Picker */}
                {product.variants.length > 0 && (
                  <div className="flex flex-col gap-2.5 pt-2 border-t border-outline-variant/70">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">
                        Colour &amp; Cut:{" "}
                        <span className="text-primary">
                          {selectedVariant?.color_name || selectedVariant?.cut_length_label || "Select"}
                        </span>
                      </span>
                      <span
                        className={`font-medium ${
                          maxStock > 0 ? "text-success" : "text-error"
                        }`}
                      >
                        {maxStock > 0 ? `${maxStock} in stock` : "Out of stock"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Choose cloth colour">
                      {product.variants.map((v) => {
                        const active = v.id === selectedVariant?.id;
                        const oos = v.stock_quantity <= 0;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            disabled={oos}
                            onClick={() => {
                              setSelectedVariantId(v.id);
                              setQuantity(1);
                              setBagNotice(null);
                            }}
                            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all disabled:opacity-45 disabled:line-through ${
                              active
                                ? "border-primary bg-primary-container text-primary ring-2 ring-primary/25"
                                : "border-outline-variant bg-surface-container-lowest text-foreground hover:border-dusty-rose"
                            }`}
                          >
                            {v.color_hex && (
                              <span
                                style={{ backgroundColor: v.color_hex }}
                                className="w-4 h-4 rounded-full border border-outline-variant ring-1 ring-black/10 shrink-0"
                              />
                            )}
                            <span>{v.color_name || v.sku}</span>
                            {v.cut_length_label && (
                              <span className="font-mono text-[10px] text-on-surface-variant">
                                {v.cut_length_label}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Quantity & CTAs */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <div className="inline-flex items-center rounded-full border border-outline-variant bg-surface-container-lowest h-12 px-2">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      disabled={quantity <= 1}
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="w-9 h-9 rounded-full hover:bg-surface-container text-primary font-semibold disabled:opacity-40"
                    >
                      −
                    </button>
                    <span className="w-9 text-center font-mono text-sm font-semibold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={quantity >= Math.max(1, maxStock)}
                      onClick={() => setQuantity((q) => Math.min(Math.max(1, maxStock), q + 1))}
                      className="w-9 h-9 rounded-full hover:bg-surface-container text-primary font-semibold disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={adding || maxStock <= 0}
                    onClick={handleAddToBag}
                    className="flex-1 min-w-[180px] h-12 rounded-full bg-primary text-on-primary hover:bg-burgundy-hover px-7 text-sm font-semibold transition-colors disabled:opacity-55"
                  >
                    {adding
                      ? "Adding to Bag…"
                      : maxStock <= 0
                        ? "Out of Stock"
                        : user
                          ? "Add to Bag"
                          : "Sign In to Add to Bag"}
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleWishlist}
                    aria-label={wishlisted ? "Remove from wishlist" : "Save to wishlist"}
                    aria-pressed={wishlisted}
                    className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                      wishlisted
                        ? "bg-primary-container border-primary text-primary"
                        : "border-outline-variant bg-surface-container-lowest text-secondary hover:border-dusty-rose"
                    }`}
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill={wishlisted ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z" />
                    </svg>
                  </button>
                </div>

                {bagNotice && (
                  <div
                    role="status"
                    className={`rounded-xl px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-2 ${
                      bagNotice.kind === "ok"
                        ? "bg-success-container text-on-success-container border border-success/30"
                        : "bg-error-container text-on-error-container border border-error/30"
                    }`}
                  >
                    <span>{bagNotice.text}</span>
                    {bagNotice.kind === "ok" && (
                      <Link href="/cart" className="font-semibold underline underline-offset-4">
                        View Bag &rarr;
                      </Link>
                    )}
                  </div>
                )}

                {/* Product Details & Care Note */}
                <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5 flex flex-col gap-3 text-sm">
                  {product.description && (
                    <div>
                      <h2 className="font-headline text-base font-semibold text-primary mb-1">
                        Weave Details
                      </h2>
                      <p className="leading-6 text-on-surface-variant whitespace-pre-line">
                        {product.description}
                      </p>
                    </div>
                  )}
                  {product.fabric_care_note && (
                    <div className="pt-2 border-t border-outline-variant/60">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary mb-0.5">
                        Fabric Care
                      </h3>
                      <p className="text-xs text-on-surface-variant">{product.fabric_care_note}</p>
                    </div>
                  )}
                  <div className="pt-2 border-t border-outline-variant/60 grid grid-cols-2 gap-3 text-xs text-on-surface-variant">
                    <span>Free shipping above ₹2,999</span>
                    <span>India Post &amp; Courier Tracked</span>
                    <span>Manual UPI / COD accepted</span>
                    <Link href="/support" className="text-primary font-semibold underline underline-offset-4">
                      Return &amp; Cut Policy
                    </Link>
                  </div>
                </div>
              </div>
            </section>

            {/* Reviews & Write a Review */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-outline-variant pt-12">
              <div className="lg:col-span-7 flex flex-col gap-5">
                <h2 className="font-headline text-2xl font-semibold text-primary">
                  Customer Reviews ({product.review_count})
                </h2>
                {product.reviews.length > 0 ? (
                  <div className="flex flex-col gap-4">
                    {product.reviews.map((rev) => (
                      <article
                        key={rev.id}
                        className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <StarRow rating={rev.rating} />
                          <span className="font-mono text-[11px] text-on-surface-variant">
                            {new Date(rev.created_at).toLocaleDateString("en-IN")}
                          </span>
                        </div>
                        <p className="text-sm leading-6 text-foreground">{rev.comment}</p>
                        <div className="flex items-center gap-2 text-xs">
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
                  <p className="rounded-2xl border border-dashed border-champagne-gold bg-surface-container-low p-6 text-sm text-on-surface-variant">
                    No approved reviews for this weave yet. Share your drape experience!
                  </p>
                )}
              </div>

              <div className="lg:col-span-5">
                <form
                  onSubmit={handleReviewSubmit}
                  className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 flex flex-col gap-4 shadow-[var(--shadow-bloom)]"
                >
                  <h3 className="font-headline text-xl font-semibold text-primary">
                    Write a Review
                  </h3>
                  <div>
                    <label htmlFor="review-rating" className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                      Rating
                    </label>
                    <select
                      id="review-rating"
                      value={revRating}
                      onChange={(e) => setRevRating(Number(e.target.value))}
                      className="w-full h-10 rounded-xl border border-outline-variant bg-background px-3 text-sm"
                    >
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n} Star{n === 1 ? "" : "s"}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="review-comment" className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                      Your Thoughts
                    </label>
                    <textarea
                      id="review-comment"
                      rows={4}
                      required
                      minLength={8}
                      value={revComment}
                      onChange={(e) => setRevComment(e.target.value)}
                      placeholder="How was the fabric sheen, colour depth, and drape?"
                      className="w-full rounded-xl border border-outline-variant bg-background p-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={revSubmitting}
                    className="h-11 rounded-full bg-primary text-on-primary hover:bg-burgundy-hover text-xs font-semibold disabled:opacity-60"
                  >
                    {revSubmitting
                      ? "Submitting…"
                      : user
                        ? "Submit Review"
                        : "Sign In to Review"}
                  </button>
                  {revNotice && (
                    <p
                      role="status"
                      className={`text-xs rounded-xl px-3.5 py-2.5 ${
                        revNotice.kind === "ok"
                          ? "bg-success-container text-on-success-container"
                          : "bg-error-container text-on-error-container"
                      }`}
                    >
                      {revNotice.text}
                    </p>
                  )}
                </form>
              </div>
            </section>

            {/* Related Products */}
            {product.related_products.length > 0 && (
              <section className="flex flex-col gap-6 border-t border-outline-variant pt-12">
                <h2 className="font-headline text-2xl sm:text-3xl font-semibold text-primary">
                  You May Also Love
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {product.related_products.map((rp) => (
                    <ProductCard key={rp.id} product={rp} />
                  ))}
                </div>
              </section>
            )}
          </div>
        );
      }}
    </StorefrontShell>
  );
}
