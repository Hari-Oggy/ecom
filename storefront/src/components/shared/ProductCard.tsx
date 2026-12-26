"use client";

import Link from "next/link";
import type { PublicProductCard } from "@/types/storefront";

interface ProductCardProps {
  product: PublicProductCard;
  wishlisted?: boolean;
  onToggleWishlist?: (productId: string) => void;
}

export function ProductCard({
  product,
  wishlisted = false,
  onToggleWishlist,
}: ProductCardProps) {
  return (
    <article className="group h-full rounded-[18px] border border-outline-variant bg-surface-container-lowest p-3.5 flex flex-col gap-3.5 shadow-[var(--shadow-bloom)] transition-transform duration-300 hover:-translate-y-0.5">
      <Link
        href={`/products/${product.slug}`}
        className="relative aspect-[4/5] rounded-xl overflow-hidden bg-surface-container block"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={product.image_url}
          alt={product.name}
          className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {product.discount_percent > 0 && (
            <span className="rounded-full bg-primary text-on-primary px-2.5 py-0.5 font-mono text-[11px] font-semibold">
              {product.discount_percent}% OFF
            </span>
          )}
          {product.in_stock ? (
            <span className="rounded-full bg-success-container text-on-success-container border border-success/30 px-2.5 py-0.5 text-[11px] font-semibold">
              In Stock
            </span>
          ) : (
            <span className="rounded-full bg-surface-container-lowest/92 text-on-surface-variant border border-outline-variant px-2.5 py-0.5 text-[11px] font-semibold">
              Out of Stock
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-col gap-1.5 px-1 flex-1">
        <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-secondary">
          <span className="truncate">
            {product.fabric_type || product.category_title || "Boutique Weave"}
          </span>
          {product.dimensions_label && (
            <span className="font-mono text-on-surface-variant shrink-0">
              {product.dimensions_label}
            </span>
          )}
        </div>

        <Link
          href={`/products/${product.slug}`}
          className="font-headline text-lg font-semibold text-primary hover:text-burgundy-hover leading-snug line-clamp-2 transition-colors"
        >
          {product.name}
        </Link>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-base font-semibold text-primary tabular-nums">
              {product.sale_price_display}
            </span>
            {product.mrp > product.sale_price && (
              <span className="font-mono text-xs text-on-surface-variant line-through tabular-nums">
                {product.mrp_display}
              </span>
            )}
          </div>

          {product.swatches.length > 0 && (
            <div className="flex items-center gap-1.5" aria-label="Available colour swatches">
              {product.swatches.map((sw) => (
                <span
                  key={`${sw.color_hex}-${sw.color_name ?? ""}`}
                  title={sw.color_name || sw.color_hex}
                  style={{ backgroundColor: sw.color_hex }}
                  className="w-4 h-4 rounded-full border border-outline-variant ring-1 ring-black/10"
                />
              ))}
            </div>
          )}
        </div>

        <div className="mt-auto pt-3 flex items-center gap-2">
          <Link
            href={`/products/${product.slug}`}
            className="flex-1 min-h-[42px] inline-flex items-center justify-center rounded-full bg-primary text-on-primary hover:bg-burgundy-hover px-4 py-2 text-xs font-semibold transition-colors"
          >
            Select Colour &amp; View
          </Link>
          {onToggleWishlist ? (
            <button
              type="button"
              onClick={() => onToggleWishlist(product.id)}
              aria-label={wishlisted ? "Remove from wishlist" : "Save to wishlist"}
              aria-pressed={wishlisted}
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                wishlisted
                  ? "bg-primary-container border-primary text-primary"
                  : "border-outline-variant bg-surface-container-low hover:bg-surface-container text-secondary"
              }`}
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill={wishlisted ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z" />
              </svg>
            </button>
          ) : (
            <Link
              href={`/products/${product.slug}`}
              aria-label="Open product details"
              className="w-10 h-10 rounded-full border border-outline-variant bg-surface-container-low hover:bg-surface-container text-secondary flex items-center justify-center transition-colors shrink-0"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z" />
              </svg>
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
