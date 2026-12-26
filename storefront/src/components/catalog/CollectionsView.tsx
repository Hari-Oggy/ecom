"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { storefrontApi } from "@/lib/storefrontApi";
import type { StorefrontProductsResponse } from "@/types/storefront";
import { ProductCard } from "@/components/shared/ProductCard";
import { StorefrontShell } from "@/components/shared/StorefrontShell";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest Arrivals" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "discount", label: "Biggest Savings" },
  { value: "rating", label: "Top Rated" },
];

export function CollectionsView() {
  const router = useRouter();
  const sp = useSearchParams();

  const category = sp.get("category") ?? "ALL";
  const fabric = sp.get("fabric") ?? "ALL";
  const qParam = sp.get("q") ?? "";
  const sort = sp.get("sort") ?? "newest";
  const inStock = sp.get("in_stock") === "true";
  const minPrice = sp.get("min_price") ?? "";
  const maxPrice = sp.get("max_price") ?? "";
  const page = Number(sp.get("page") ?? "1") || 1;

  const queryKey = `${qParam}|${category}|${fabric}|${minPrice}|${maxPrice}|${inStock}|${sort}|${page}`;
  const [data, setData] = useState<StorefrontProductsResponse | null>(null);
  const [loadedKey, setLoadedKey] = useState<string>("");
  const loading = loadedKey !== queryKey;
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    void storefrontApi
      .listProducts({
        q: qParam,
        category,
        fabric,
        min_price: minPrice,
        max_price: maxPrice,
        in_stock: inStock,
        sort,
        page,
        limit: 12,
      })
      .then((res) => {
        if (!active) return;
        setData(res);
        setLoadedKey(queryKey);
      });
    return () => {
      active = false;
    };
  }, [qParam, category, fabric, minPrice, maxPrice, inStock, sort, page, queryKey]);

  useEffect(() => {
    void storefrontApi.getWishlist().then((w) => {
      if (w.ok && w.data) setWishlistIds(new Set(w.data.items.map((i) => i.id)));
    });
  }, []);

  const updateParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (!v || v === "ALL" || v === "false") next.delete(k);
      else next.set(k, v);
    }
    if (!("page" in patch)) next.delete("page");
    const qs = next.toString();
    router.push(`/collections${qs ? `?${qs}` : ""}`);
  };

  const activeCategoryObj = data?.categories.find((c) => c.slug === category);

  return (
    <StorefrontShell activeNav="collections">
      {({ user }) => {
        const handleToggleWishlist = async (productId: string) => {
          if (!user) {
            router.push(`/login?next=/collections`);
            return;
          }
          const res = wishlistIds.has(productId)
            ? await storefrontApi.removeFromWishlist(productId)
            : await storefrontApi.addToWishlist(productId);
          if (res.ok && res.data) setWishlistIds(new Set(res.data.items.map((i) => i.id)));
        };

        return (
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-10 flex flex-col gap-8">
            {/* Header & Breadcrumb */}
            <div className="flex flex-col gap-2">
              <nav aria-label="Breadcrumb" className="text-xs text-on-surface-variant flex items-center gap-2">
                <Link href="/" className="hover:text-primary">Home</Link>
                <span>/</span>
                <span className="text-primary font-medium">
                  {activeCategoryObj ? activeCategoryObj.title : "All Collections"}
                </span>
              </nav>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl sm:text-4xl font-semibold text-primary">
                    {activeCategoryObj ? activeCategoryObj.title : "All Sarees, Chudithar & Fabrics"}
                  </h1>
                  <p className="text-sm text-on-surface-variant mt-1">
                    {activeCategoryObj?.subtitle ||
                      "Explore authentic sarees, 3-piece unstitched Chudithar sets, and custom cut-length weaves straight from our live catalog."}
                  </p>
                </div>
                {data && (
                  <span className="font-mono text-xs text-secondary">
                    {data.pagination.total} piece(s) found
                  </span>
                )}
              </div>
            </div>

            {/* Category Quick Tabs (Sarees, Chudithar, etc.) */}
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by collection">
              <button
                type="button"
                aria-pressed={category === "ALL"}
                onClick={() => updateParams({ category: null })}
                className={`min-h-[40px] rounded-full px-5 py-2 text-xs font-semibold border transition-colors ${
                  category === "ALL"
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface-container-lowest text-foreground border-outline-variant hover:border-dusty-rose"
                }`}
              >
                All Collections
              </button>
              {(data?.categories ?? []).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={category === cat.slug}
                  onClick={() => updateParams({ category: cat.slug })}
                  className={`min-h-[40px] rounded-full px-5 py-2 text-xs font-semibold border transition-colors ${
                    category === cat.slug
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface-container-lowest text-foreground border-outline-variant hover:border-dusty-rose"
                  }`}
                >
                  {cat.title} ({cat.product_count})
                </button>
              ))}
            </div>

            {/* Search / Fabric / Price / Sort Toolbar */}
            <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <form
                className="md:col-span-4 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const val = String(fd.get("q") ?? "").trim();
                  updateParams({ q: val || null });
                }}
              >
                <div className="flex-1">
                  <label htmlFor="catalog-search" className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                    Search Sarees, Chudithar, Colours
                  </label>
                  <input
                    key={qParam}
                    id="catalog-search"
                    name="q"
                    type="search"
                    defaultValue={qParam}
                    placeholder="e.g. Chudithar, Kanchipuram, rose..."
                    className="w-full h-10 rounded-xl border border-outline-variant bg-background px-3.5 text-sm focus:border-primary"
                  />
                </div>
                <button
                  type="submit"
                  className="self-end h-10 rounded-xl bg-primary text-on-primary px-4 text-xs font-semibold hover:bg-burgundy-hover transition-colors"
                >
                  Search
                </button>
              </form>

              <div className="md:col-span-2">
                <label htmlFor="catalog-fabric" className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                  Fabric Type
                </label>
                <select
                  id="catalog-fabric"
                  value={fabric}
                  onChange={(e) => updateParams({ fabric: e.target.value })}
                  className="w-full h-10 rounded-xl border border-outline-variant bg-background px-3 text-sm"
                >
                  <option value="ALL">All Fabrics</option>
                  {(data?.fabric_types ?? []).map((f) => (
                    <option key={f.id} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="min-price" className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                    Min ₹
                  </label>
                  <input
                    id="min-price"
                    type="number"
                    min="0"
                    value={minPrice}
                    onChange={(e) => updateParams({ min_price: e.target.value || null })}
                    placeholder="0"
                    className="w-full h-10 rounded-xl border border-outline-variant bg-background px-2.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="max-price" className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                    Max ₹
                  </label>
                  <input
                    id="max-price"
                    type="number"
                    min="0"
                    value={maxPrice}
                    onChange={(e) => updateParams({ max_price: e.target.value || null })}
                    placeholder="Any"
                    className="w-full h-10 rounded-xl border border-outline-variant bg-background px-2.5 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="catalog-sort" className="block text-[11px] font-semibold text-on-surface-variant mb-1">
                  Sort By
                </label>
                <select
                  id="catalog-sort"
                  value={sort}
                  onChange={(e) => updateParams({ sort: e.target.value })}
                  className="w-full h-10 rounded-xl border border-outline-variant bg-background px-3 text-sm"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 flex items-center justify-between gap-2 h-10">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inStock}
                    onChange={(e) => updateParams({ in_stock: e.target.checked ? "true" : null })}
                    className="w-4 h-4 accent-primary"
                  />
                  In stock
                </label>
                {(category !== "ALL" || fabric !== "ALL" || qParam || minPrice || maxPrice || inStock) && (
                  <button
                    type="button"
                    onClick={() => router.push("/collections")}
                    className="text-xs font-semibold text-primary underline underline-offset-4"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Product Grid */}
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" aria-hidden="true">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="rounded-[18px] border border-outline-variant bg-surface-container-lowest p-3.5 animate-pulse flex flex-col gap-3">
                    <div className="aspect-[4/5] rounded-xl bg-surface-container" />
                    <div className="h-5 w-3/4 rounded bg-surface-container" />
                    <div className="h-10 rounded-full bg-surface-container-low" />
                  </div>
                ))}
              </div>
            ) : data && data.items.length > 0 ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {data.items.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      wishlisted={wishlistIds.has(product.id)}
                      onToggleWishlist={handleToggleWishlist}
                    />
                  ))}
                </div>

                {data.pagination.total_pages > 1 && (
                  <div className="flex items-center justify-center gap-3 pt-4">
                    <button
                      type="button"
                      disabled={data.pagination.page <= 1}
                      onClick={() => updateParams({ page: String(data.pagination.page - 1) })}
                      className="rounded-full border border-outline-variant bg-surface-container-lowest px-5 py-2 text-xs font-semibold text-primary disabled:opacity-40"
                    >
                      &larr; Previous
                    </button>
                    <span className="font-mono text-xs text-on-surface-variant">
                      Page {data.pagination.page} of {data.pagination.total_pages}
                    </span>
                    <button
                      type="button"
                      disabled={data.pagination.page >= data.pagination.total_pages}
                      onClick={() => updateParams({ page: String(data.pagination.page + 1) })}
                      className="rounded-full border border-outline-variant bg-surface-container-lowest px-5 py-2 text-xs font-semibold text-primary disabled:opacity-40"
                    >
                      Next &rarr;
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-champagne-gold bg-surface-container-low p-12 text-center flex flex-col items-center gap-3">
                <p className="text-sm text-on-surface-variant">
                  No sarees, Chudithar sets, or fabrics match your current filters.
                </p>
                <button
                  type="button"
                  onClick={() => router.push("/collections")}
                  className="rounded-full bg-primary text-on-primary px-6 py-2.5 text-xs font-semibold hover:bg-burgundy-hover transition-colors"
                >
                  Show All Collections
                </button>
              </div>
            )}
          </div>
        );
      }}
    </StorefrontShell>
  );
}
