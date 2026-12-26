"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { storefrontApi } from "@/lib/storefrontApi";
import type { CartResponse, CustomerAddress, PublicOrder } from "@/types/storefront";
import { StorefrontShell } from "@/components/shared/StorefrontShell";

export function CheckoutView() {
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);

  const [selectedAddressId, setSelectedAddressId] = useState<string>("NEW");
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");

  const [paymentMethod, setPaymentMethod] = useState<"upi" | "cod">("upi");
  const [paymentRef, setPaymentRef] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<PublicOrder | null>(null);

  // Stable idempotency key per checkout form session prevents duplicate orders on double-click
  const idemKeyRef = useRef<string>("");

  useEffect(() => {
    if (!idemKeyRef.current) {
      idemKeyRef.current =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `chk-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    let active = true;
    void Promise.all([storefrontApi.getCart(), storefrontApi.listAddresses()]).then(
      ([cartRes, addrRes]) => {
        if (!active) return;
        if (cartRes.status === 401 || addrRes.status === 401) {
          setUnauth(true);
        } else {
          if (cartRes.ok && cartRes.data) setCart(cartRes.data);
          if (addrRes.ok && addrRes.data) {
            setAddresses(addrRes.data);
            const def = addrRes.data.find((a) => a.is_default) ?? addrRes.data[0];
            if (def) setSelectedAddressId(def.id);
          }
        }
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <StorefrontShell activeNav="cart">
      {({ user, setCartCount }) => {
        const effectiveName = recipientName || user?.username || "";
        const effectivePhone = phone || user?.phone || "";

        const handleSubmit = async (e: React.FormEvent) => {
          e.preventDefault();
          if (submitting) return;
          setErrorMsg(null);
          setSubmitting(true);

          const fd = new FormData();
          fd.set("idempotency_key", idemKeyRef.current);
          fd.set("recipient_name", effectiveName.trim());
          fd.set("phone", effectivePhone.trim());
          fd.set("payment_method", paymentMethod);
          if (notes.trim()) fd.set("customer_notes", notes.trim());

          if (selectedAddressId !== "NEW") {
            fd.set("address_id", selectedAddressId);
          } else {
            fd.set("address_line_1", line1.trim());
            if (line2.trim()) fd.set("address_line_2", line2.trim());
            fd.set("city", city.trim());
            fd.set("state", stateName.trim());
            fd.set("pincode", pincode.trim());
          }

          if (paymentMethod === "upi") {
            if (paymentRef.trim()) fd.set("payment_reference", paymentRef.trim());
            if (proofFile) fd.set("payment_proof", proofFile);
          }

          const res = await storefrontApi.checkout(fd, idemKeyRef.current);
          setSubmitting(false);

          if (res.ok && res.data?.order) {
            setConfirmedOrder(res.data.order);
            setCartCount(0);
          } else {
            setErrorMsg(res.message ?? "Could not place your order. Please try again.");
          }
        };

        if (loading) {
          return (
            <div className="max-w-5xl mx-auto px-5 py-16 text-center text-sm text-on-surface-variant">
              Preparing checkout…
            </div>
          );
        }

        if (unauth) {
          return (
            <div className="max-w-xl mx-auto px-5 py-20 text-center flex flex-col items-center gap-4">
              <h1 className="font-display text-3xl text-primary">Sign In to Checkout</h1>
              <Link
                href="/login?next=/checkout"
                className="rounded-full bg-primary text-on-primary px-7 py-3 text-sm font-semibold"
              >
                Sign In
              </Link>
            </div>
          );
        }

        if (confirmedOrder) {
          return (
            <div className="max-w-2xl mx-auto px-5 py-16 flex flex-col items-center text-center gap-5 lunara-enter">
              <div className="w-16 h-16 rounded-full bg-success-container text-success flex items-center justify-center border border-success/30">
                <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-primary">
                Order Confirmed!
              </h1>
              <p className="text-sm text-on-surface-variant max-w-md">
                Thank you for shopping with Lunara Fashion. Your order{" "}
                <strong className="font-mono text-primary">{confirmedOrder.order_number}</strong>{" "}
                for{" "}
                <strong className="font-mono text-primary">
                  {confirmedOrder.total_amount_display}
                </strong>{" "}
                has been placed and is now in our dispatch queue.
              </p>
              <div className="w-full rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 text-left text-xs flex flex-col gap-2">
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Order Status</span>
                  <span className="font-mono font-semibold text-primary">
                    {confirmedOrder.order_status}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Payment Status</span>
                  <span className="font-mono font-semibold text-primary">
                    {confirmedOrder.payment_status}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Method</span>
                  <span className="font-mono uppercase">
                    {confirmedOrder.payment?.payment_method ?? "—"}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/account?tab=orders"
                  className="rounded-full bg-primary text-on-primary hover:bg-burgundy-hover px-7 py-3 text-sm font-semibold"
                >
                  Track in My Orders
                </Link>
                <Link
                  href="/collections"
                  className="rounded-full border border-outline-variant bg-surface-container-lowest px-7 py-3 text-sm font-semibold text-primary"
                >
                  Continue Shopping
                </Link>
              </div>
            </div>
          );
        }

        if (!cart || cart.items.length === 0) {
          return (
            <div className="max-w-xl mx-auto px-5 py-20 text-center flex flex-col items-center gap-4">
              <h1 className="font-display text-3xl text-primary">Your Bag Is Empty</h1>
              <Link
                href="/collections"
                className="rounded-full bg-primary text-on-primary px-7 py-3 text-sm font-semibold"
              >
                Explore Collections
              </Link>
            </div>
          );
        }

        return (
          <div className="max-w-6xl mx-auto px-5 sm:px-8 lg:px-12 py-10">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-primary mb-8">
              Checkout
            </h1>

            <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7 flex flex-col gap-6">
                {errorMsg && (
                  <div role="alert" className="rounded-xl bg-error-container text-on-error-container px-4 py-3 text-sm">
                    {errorMsg}
                  </div>
                )}

                {/* Contact & Delivery Address */}
                <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 flex flex-col gap-4">
                  <h2 className="font-headline text-xl font-semibold text-primary">
                    1. Delivery Details
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="chk-name" className="block text-xs font-semibold text-on-surface-variant mb-1">
                        Recipient Name
                      </label>
                      <input
                        id="chk-name"
                        required
                        value={effectiveName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        className="w-full h-11 rounded-xl border border-outline-variant bg-background px-3.5 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="chk-phone" className="block text-xs font-semibold text-on-surface-variant mb-1">
                        Mobile Number
                      </label>
                      <input
                        id="chk-phone"
                        type="tel"
                        required
                        value={effectivePhone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full h-11 rounded-xl border border-outline-variant bg-background px-3.5 text-sm font-mono"
                      />
                    </div>
                  </div>

                  {addresses.length > 0 && (
                    <div className="flex flex-col gap-2 pt-1">
                      <span className="text-xs font-semibold text-on-surface-variant">
                        Saved Addresses
                      </span>
                      {addresses.map((addr) => (
                        <label
                          key={addr.id}
                          className={`rounded-xl border p-3.5 flex items-start gap-3 cursor-pointer transition-colors ${
                            selectedAddressId === addr.id
                              ? "border-primary bg-primary-container/50"
                              : "border-outline-variant bg-background"
                          }`}
                        >
                          <input
                            type="radio"
                            name="address_choice"
                            checked={selectedAddressId === addr.id}
                            onChange={() => setSelectedAddressId(addr.id)}
                            className="mt-1 accent-primary"
                          />
                          <div className="text-xs leading-5">
                            <div className="font-semibold text-foreground">
                              {addr.address_line_1}
                              {addr.address_line_2 ? `, ${addr.address_line_2}` : ""}
                            </div>
                            <div className="text-on-surface-variant">
                              {addr.city}, {addr.state} — {addr.pincode}
                            </div>
                          </div>
                        </label>
                      ))}
                      <label
                        className={`rounded-xl border p-3.5 flex items-center gap-3 cursor-pointer text-xs font-semibold ${
                          selectedAddressId === "NEW"
                            ? "border-primary bg-primary-container/50"
                            : "border-outline-variant bg-background"
                        }`}
                      >
                        <input
                          type="radio"
                          name="address_choice"
                          checked={selectedAddressId === "NEW"}
                          onChange={() => setSelectedAddressId("NEW")}
                          className="accent-primary"
                        />
                        <span>Deliver to a new address</span>
                      </label>
                    </div>
                  )}

                  {selectedAddressId === "NEW" && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      <div className="sm:col-span-3">
                        <label htmlFor="chk-line1" className="block text-xs font-semibold text-on-surface-variant mb-1">
                          Address Line 1
                        </label>
                        <input
                          id="chk-line1"
                          required
                          value={line1}
                          onChange={(e) => setLine1(e.target.value)}
                          placeholder="House / Flat, Street Name"
                          className="w-full h-11 rounded-xl border border-outline-variant bg-background px-3.5 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label htmlFor="chk-line2" className="block text-xs font-semibold text-on-surface-variant mb-1">
                          Landmark / Area (Optional)
                        </label>
                        <input
                          id="chk-line2"
                          value={line2}
                          onChange={(e) => setLine2(e.target.value)}
                          className="w-full h-11 rounded-xl border border-outline-variant bg-background px-3.5 text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="chk-city" className="block text-xs font-semibold text-on-surface-variant mb-1">
                          City
                        </label>
                        <input
                          id="chk-city"
                          required
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full h-11 rounded-xl border border-outline-variant bg-background px-3.5 text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="chk-state" className="block text-xs font-semibold text-on-surface-variant mb-1">
                          State
                        </label>
                        <input
                          id="chk-state"
                          required
                          value={stateName}
                          onChange={(e) => setStateName(e.target.value)}
                          className="w-full h-11 rounded-xl border border-outline-variant bg-background px-3.5 text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="chk-pin" className="block text-xs font-semibold text-on-surface-variant mb-1">
                          6-Digit Pincode
                        </label>
                        <input
                          id="chk-pin"
                          required
                          pattern="[0-9]{6}"
                          maxLength={6}
                          value={pincode}
                          onChange={(e) => setPincode(e.target.value)}
                          placeholder="600001"
                          className="w-full h-11 rounded-xl border border-outline-variant bg-background px-3.5 text-sm font-mono"
                        />
                      </div>
                    </div>
                  )}
                </section>

                {/* Payment Method */}
                <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 flex flex-col gap-4">
                  <h2 className="font-headline text-xl font-semibold text-primary">
                    2. Payment Method
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("upi")}
                      className={`rounded-xl border p-4 text-left transition-colors ${
                        paymentMethod === "upi"
                          ? "border-primary bg-primary-container/60"
                          : "border-outline-variant bg-background"
                      }`}
                    >
                      <div className="text-sm font-semibold text-primary">UPI Payment</div>
                      <div className="text-xs text-on-surface-variant mt-0.5">
                        Enter UTR or upload payment screenshot
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("cod")}
                      className={`rounded-xl border p-4 text-left transition-colors ${
                        paymentMethod === "cod"
                          ? "border-primary bg-primary-container/60"
                          : "border-outline-variant bg-background"
                      }`}
                    >
                      <div className="text-sm font-semibold text-primary">Cash on Delivery</div>
                      <div className="text-xs text-on-surface-variant mt-0.5">
                        Pay on receipt via India Post / courier
                      </div>
                    </button>
                  </div>

                  {paymentMethod === "upi" && (
                    <div className="rounded-xl border border-champagne-gold/70 bg-surface-container-low p-4 flex flex-col gap-3">
                      <p className="text-xs text-on-surface-variant">
                        Pay <strong>{cart.total_amount_display}</strong> via your UPI app and provide
                        your transaction reference (UTR) or payment screenshot for verification.
                      </p>
                      <div>
                        <label htmlFor="chk-utr" className="block text-xs font-semibold text-on-surface-variant mb-1">
                          UPI Transaction ID / UTR
                        </label>
                        <input
                          id="chk-utr"
                          value={paymentRef}
                          onChange={(e) => setPaymentRef(e.target.value)}
                          placeholder="e.g. 436123456789"
                          className="w-full h-10 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="chk-proof" className="block text-xs font-semibold text-on-surface-variant mb-1">
                          Payment Screenshot (Optional if UTR entered)
                        </label>
                        <input
                          id="chk-proof"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                          className="block w-full text-xs text-on-surface-variant file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-1.5 file:text-xs file:font-semibold file:text-on-primary"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="chk-notes" className="block text-xs font-semibold text-on-surface-variant mb-1">
                      Tailoring / Delivery Notes (Optional)
                    </label>
                    <textarea
                      id="chk-notes"
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Gift wrap request, blouse cut note, or preferred delivery time"
                      className="w-full rounded-xl border border-outline-variant bg-background p-3 text-sm"
                    />
                  </div>
                </section>
              </div>

              {/* Order Review Sidebar */}
              <aside className="lg:col-span-5 rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 flex flex-col gap-4 shadow-[var(--shadow-bloom)] lg:sticky lg:top-24">
                <h2 className="font-headline text-xl font-semibold text-primary">
                  Order Review ({cart.item_count})
                </h2>
                <ul className="flex flex-col gap-3 max-h-[340px] overflow-y-auto pr-1">
                  {cart.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 text-xs">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.product_image}
                        alt=""
                        className="w-12 h-14 rounded-lg object-cover object-top border border-outline-variant shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-foreground truncate">
                          {item.product_name}
                        </div>
                        <div className="text-on-surface-variant">
                          Qty {item.quantity}
                          {item.color_name ? ` · ${item.color_name}` : ""}
                        </div>
                      </div>
                      <span className="font-mono font-semibold text-primary shrink-0">
                        {item.line_total_display}
                      </span>
                    </li>
                  ))}
                </ul>

                <dl className="border-t border-outline-variant pt-4 flex flex-col gap-2 text-sm">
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
                  <div className="flex justify-between border-t border-outline-variant pt-3 text-base font-semibold text-primary">
                    <dt>Payable Total</dt>
                    <dd className="font-mono tabular-nums">{cart.total_amount_display}</dd>
                  </div>
                </dl>

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-12 rounded-full bg-primary text-on-primary hover:bg-burgundy-hover text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {submitting
                    ? "Placing Order…"
                    : `Place Order (${cart.total_amount_display})`}
                </button>
              </aside>
            </form>
          </div>
        );
      }}
    </StorefrontShell>
  );
}
