"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { storefrontApi } from "@/lib/storefrontApi";
import type { CartResponse } from "@/types/storefront";
import { StorefrontShell } from "@/components/shared/StorefrontShell";

export function CartView() {
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void storefrontApi.getCart().then((res) => {
      if (!active) return;
      if (res.status === 401) {
        setUnauth(true);
      } else if (res.ok && res.data) {
        setCart(res.data);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <StorefrontShell activeNav="cart">
      {({ setCartCount }) => {
        const handleUpdateQty = async (itemId: string, nextQty: number) => {
          setBusyId(itemId);
          setNotice(null);
          const res = await storefrontApi.updateCartItem(itemId, nextQty);
          setBusyId(null);
          if (res.ok && res.data) {
            setCart(res.data);
            setCartCount(res.data.item_count);
          } else {
            setNotice(res.message ?? "Could not update quantity.");
          }
        };

        const handleRemove = async (itemId: string) => {
          setBusyId(itemId);
          setNotice(null);
          const res = await storefrontApi.removeCartItem(itemId);
          setBusyId(null);
          if (res.ok && res.data) {
            setCart(res.data);
            setCartCount(res.data.item_count);
          } else {
            setNotice(res.message ?? "Could not remove item.");
          }
        };

        if (loading) {
          return (
            <div className="max-w-5xl mx-auto px-5 py-16 text-center text-sm text-on-surface-variant">
              Loading your shopping bag…
            </div>
          );
        }

        if (unauth) {
          return (
            <div className="max-w-xl mx-auto px-5 py-20 text-center flex flex-col items-center gap-4">
              <h1 className="font-display text-3xl font-semibold text-primary">
                Your Shopping Bag
              </h1>
              <p className="text-sm text-on-surface-variant">
                Sign in to view your saved sarees, Chudithar sets, and exact cut-length bag items.
              </p>
              <Link
                href="/login?next=/cart"
                className="rounded-full bg-primary text-on-primary hover:bg-burgundy-hover px-7 py-3 text-sm font-semibold"
              >
                Sign In to Continue
              </Link>
            </div>
          );
        }

        const remainingFreeShip = cart
          ? Math.max(0, cart.free_shipping_threshold - cart.subtotal)
          : 0;
        const progressPct = cart
          ? Math.min(100, (cart.subtotal / cart.free_shipping_threshold) * 100)
          : 0;

        return (
          <div className="max-w-6xl mx-auto px-5 sm:px-8 lg:px-12 py-10 flex flex-col gap-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-primary">
                  Shopping Bag
                </h1>
                <p className="text-sm text-on-surface-variant mt-1">
                  {cart?.item_count ?? 0} item(s) ready for dispatch
                </p>
              </div>
              <Link
                href="/collections"
                className="text-xs font-semibold text-primary underline underline-offset-4"
              >
                &larr; Continue Shopping
              </Link>
            </div>

            {notice && (
              <div role="alert" className="rounded-xl bg-error-container text-on-error-container px-4 py-3 text-sm">
                {notice}
              </div>
            )}

            {!cart || cart.items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-champagne-gold bg-surface-container-low p-14 text-center flex flex-col items-center gap-4">
                <p className="text-sm text-on-surface-variant">
                  Your bag is currently empty. Discover our handwoven sarees and 3-piece Chudithar sets.
                </p>
                <div className="flex flex-wrap gap-3 justify-center">
                  <Link
                    href="/collections?category=sarees"
                    className="rounded-full bg-primary text-on-primary px-6 py-2.5 text-xs font-semibold"
                  >
                    Shop Sarees
                  </Link>
                  <Link
                    href="/collections?category=chudithar-sets"
                    className="rounded-full border border-champagne-gold bg-surface-container-lowest text-primary px-6 py-2.5 text-xs font-semibold"
                  >
                    Shop Chudithar
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Bag Line Items */}
                <div className="lg:col-span-8 flex flex-col gap-4">
                  {/* Free shipping indicator */}
                  <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-2">
                    <span className="text-xs font-medium text-primary">
                      {remainingFreeShip <= 0
                        ? "You have unlocked FREE India Post / courier shipping!"
                        : `Add ₹${remainingFreeShip.toFixed(0)} more to unlock free shipping.`}
                    </span>
                    <div className="h-2 rounded-full bg-surface-container-highest overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {cart.items.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 flex gap-4 shadow-[var(--shadow-bloom)]"
                    >
                      <Link
                        href={`/products/${item.product_slug}`}
                        className="w-24 h-28 sm:w-28 sm:h-32 rounded-xl overflow-hidden bg-surface-container shrink-0"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.product_image}
                          alt={item.product_name}
                          className="w-full h-full object-cover object-top"
                        />
                      </Link>
                      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/products/${item.product_slug}`}
                            className="font-headline text-base sm:text-lg font-semibold text-primary hover:underline line-clamp-2"
                          >
                            {item.product_name}
                          </Link>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleRemove(item.id)}
                            className="text-xs text-on-surface-variant hover:text-error shrink-0"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                          {item.color_hex && (
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                style={{ backgroundColor: item.color_hex }}
                                className="w-3.5 h-3.5 rounded-full border border-outline-variant ring-1 ring-black/10"
                              />
                              <span>{item.color_name || item.color_hex}</span>
                            </span>
                          )}
                          {item.cut_length_label && (
                            <span className="font-mono">{item.cut_length_label}</span>
                          )}
                          {item.sku && <span className="font-mono text-[11px]">{item.sku}</span>}
                        </div>

                        <div className="mt-auto pt-2 flex flex-wrap items-center justify-between gap-3">
                          <div className="inline-flex items-center rounded-full border border-outline-variant bg-background h-9 px-1">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              disabled={busyId === item.id || item.quantity <= 1}
                              onClick={() => handleUpdateQty(item.id, item.quantity - 1)}
                              className="w-7 h-7 rounded-full hover:bg-surface-container text-primary font-semibold disabled:opacity-40"
                            >
                              −
                            </button>
                            <span className="w-8 text-center font-mono text-xs font-semibold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              disabled={busyId === item.id || item.quantity >= item.max_stock}
                              onClick={() => handleUpdateQty(item.id, item.quantity + 1)}
                              className="w-7 h-7 rounded-full hover:bg-surface-container text-primary font-semibold disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>

                          <div className="text-right">
                            <div className="font-mono text-base font-semibold text-primary tabular-nums">
                              {item.line_total_display}
                            </div>
                            {item.quantity > 1 && (
                              <div className="font-mono text-[11px] text-on-surface-variant">
                                {item.unit_price_display} each
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>

                {/* Summary Panel */}
                <aside className="lg:col-span-4 rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 flex flex-col gap-4 shadow-[var(--shadow-bloom)] lg:sticky lg:top-24">
                  <h2 className="font-headline text-xl font-semibold text-primary">
                    Order Summary
                  </h2>
                  <dl className="flex flex-col gap-2.5 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-on-surface-variant">Subtotal</dt>
                      <dd className="font-mono tabular-nums">{cart.subtotal_display}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-on-surface-variant">Shipping</dt>
                      <dd className="font-mono tabular-nums">
                        {cart.shipping_fee === 0 ? "FREE" : cart.shipping_fee_display}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-outline-variant pt-3 font-semibold text-base text-primary">
                      <dt>Total</dt>
                      <dd className="font-mono tabular-nums">{cart.total_amount_display}</dd>
                    </div>
                  </dl>
                  <Link
                    href="/checkout"
                    className="h-12 rounded-full bg-primary text-on-primary hover:bg-burgundy-hover inline-flex items-center justify-center text-sm font-semibold transition-colors"
                  >
                    Proceed to Checkout &rarr;
                  </Link>
                  <p className="text-[11px] text-on-surface-variant text-center">
                    Secure UPI &amp; Cash on Delivery &bull; Tracked via India Post &amp; Courier
                  </p>
                </aside>
              </div>
            )}
          </div>
        );
      }}
    </StorefrontShell>
  );
}
