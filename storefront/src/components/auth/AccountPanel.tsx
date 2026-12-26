"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { authApi } from "@/lib/authApi";
import { storefrontApi } from "@/lib/storefrontApi";
import type { StorefrontUser } from "@/types/auth";
import type {
  CustomerAddress,
  CustomerEnquiry,
  PublicOrder,
  PublicProductCard,
} from "@/types/storefront";
import { ProductCard } from "@/components/shared/ProductCard";
import { StorefrontShell } from "@/components/shared/StorefrontShell";

type AccountTab = "orders" | "addresses" | "wishlist" | "enquiries" | "profile";

const STATUS_BADGE: Record<string, string> = {
  DELIVERED: "bg-success-container text-on-success-container border-success/30",
  PAID: "bg-success-container text-on-success-container border-success/30",
  CAPTURED: "bg-success-container text-on-success-container border-success/30",
  SHIPPED: "bg-tertiary-container text-on-tertiary-container border-champagne-gold",
  CONFIRMED: "bg-primary-container text-primary border-primary/25",
  CANCELLED: "bg-error-container text-on-error-container border-error/30",
  FAILED: "bg-error-container text-on-error-container border-error/30",
};

export function AccountPanel() {
  const router = useRouter();
  const sp = useSearchParams();
  const initialTab = (sp.get("tab") as AccountTab | null) ?? "orders";
  const [tab, setTab] = useState<AccountTab>(
    ["orders", "addresses", "wishlist", "enquiries", "profile"].includes(initialTab)
      ? initialTab
      : "orders",
  );

  const [user, setUser] = useState<StorefrontUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  const [orders, setOrders] = useState<PublicOrder[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [wishlist, setWishlist] = useState<PublicProductCard[]>([]);
  const [enquiries, setEnquiries] = useState<CustomerEnquiry[]>([]);

  // Address form state
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [editAddrId, setEditAddrId] = useState<string | null>(null);
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [addrMsg, setAddrMsg] = useState<string | null>(null);
  const [savingAddr, setSavingAddr] = useState(false);

  useEffect(() => {
    let active = true;
    void authApi.me().then(async (res) => {
      if (!active) return;
      if (!res.ok || !res.data.user) {
        router.replace("/login?next=/account");
        return;
      }
      setUser(res.data.user);
      const [ordRes, addrRes, wlRes, enqRes] = await Promise.all([
        storefrontApi.listOrders(),
        storefrontApi.listAddresses(),
        storefrontApi.getWishlist(),
        storefrontApi.listMyEnquiries(),
      ]);
      if (!active) return;
      if (ordRes.ok && ordRes.data) setOrders(ordRes.data);
      if (addrRes.ok && addrRes.data) setAddresses(addrRes.data);
      if (wlRes.ok && wlRes.data) setWishlist(wlRes.data.items);
      if (enqRes.ok && enqRes.data) setEnquiries(enqRes.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [router]);

  const resetAddrForm = () => {
    setEditAddrId(null);
    setLine1("");
    setLine2("");
    setCity("");
    setStateName("");
    setPincode("");
    setIsDefault(false);
    setShowAddrForm(false);
    setAddrMsg(null);
  };

  const openEditAddr = (a: CustomerAddress) => {
    setEditAddrId(a.id);
    setLine1(a.address_line_1);
    setLine2(a.address_line_2 ?? "");
    setCity(a.city);
    setStateName(a.state);
    setPincode(a.pincode);
    setIsDefault(a.is_default);
    setShowAddrForm(true);
    setAddrMsg(null);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddr(true);
    setAddrMsg(null);
    const res = await storefrontApi.upsertAddress({
      id: editAddrId ?? undefined,
      address_line_1: line1,
      address_line_2: line2 || undefined,
      city,
      state: stateName,
      pincode,
      is_default: isDefault,
    });
    setSavingAddr(false);
    if (res.ok && res.data) {
      setAddresses(res.data);
      resetAddrForm();
    } else {
      setAddrMsg(res.message ?? "Could not save address.");
    }
  };

  const handleDeleteAddress = async (id: string) => {
    const res = await storefrontApi.deleteAddress(id);
    if (res.ok && res.data) setAddresses(res.data);
  };

  const handleSetDefaultAddress = async (a: CustomerAddress) => {
    const res = await storefrontApi.upsertAddress({
      id: a.id,
      address_line_1: a.address_line_1,
      address_line_2: a.address_line_2 ?? undefined,
      city: a.city,
      state: a.state,
      pincode: a.pincode,
      is_default: true,
    });
    if (res.ok && res.data) setAddresses(res.data);
  };

  const handleRemoveWishlist = async (productId: string) => {
    const res = await storefrontApi.removeFromWishlist(productId);
    if (res.ok && res.data) setWishlist(res.data.items);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await authApi.logout();
    router.replace("/login");
    router.refresh();
  };

  return (
    <StorefrontShell activeNav="account">
      {() => {
        if (loading) {
          return (
            <div className="max-w-5xl mx-auto px-5 py-16 text-center text-sm text-on-surface-variant">
              Loading your Lunara account…
            </div>
          );
        }
        if (!user) return null;

        const tabs: Array<{ id: AccountTab; label: string; count?: number }> = [
          { id: "orders", label: "Orders & Tracking", count: orders.length },
          { id: "addresses", label: "Saved Addresses", count: addresses.length },
          { id: "wishlist", label: "Wishlist", count: wishlist.length },
          { id: "enquiries", label: "My Enquiries", count: enquiries.length },
          { id: "profile", label: "Profile" },
        ];

        return (
          <div className="max-w-6xl mx-auto px-5 sm:px-8 lg:px-12 py-10 flex flex-col gap-6 lunara-enter">
            {/* Member Summary Card */}
            <section className="rounded-[24px] border border-outline-variant bg-surface-container-lowest p-6 sm:p-8 shadow-[var(--shadow-bloom)] flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                {user.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatar_url}
                    alt={user.username}
                    className="w-16 h-16 rounded-full object-cover border border-champagne-gold"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-surface-container-low border border-champagne-gold flex items-center justify-center font-display text-2xl font-semibold text-primary">
                    {user.username.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="flex flex-col gap-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-headline text-2xl font-semibold text-primary truncate">
                      {user.username}
                    </h1>
                    <span className="rounded-full bg-success-container text-on-success-container px-2.5 py-0.5 font-mono text-[11px] uppercase">
                      {user.auth_provider === "google" ? "Google Verified" : "Email Member"}
                    </span>
                  </div>
                  <p className="text-sm text-on-surface-variant truncate">{user.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/collections"
                  className="rounded-full bg-primary text-on-primary hover:bg-burgundy-hover px-5 py-2.5 text-xs font-semibold transition-colors"
                >
                  Explore Collections
                </Link>
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={handleSignOut}
                  className="rounded-full border border-outline-variant bg-surface-container-low hover:bg-surface-container px-4 py-2.5 text-xs font-semibold text-primary disabled:opacity-60"
                >
                  {signingOut ? "Signing Out…" : "Sign Out"}
                </button>
              </div>
            </section>

            {/* Tab Bar */}
            <div className="flex flex-wrap gap-2 border-b border-outline-variant pb-3" role="tablist">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold border transition-colors ${
                    tab === t.id
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface-container-lowest text-foreground border-outline-variant hover:border-dusty-rose"
                  }`}
                >
                  {t.label}
                  {typeof t.count === "number" ? ` (${t.count})` : ""}
                </button>
              ))}
            </div>

            {/* ORDERS TAB */}
            {tab === "orders" && (
              <section className="flex flex-col gap-4">
                {orders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-champagne-gold bg-surface-container-low p-10 text-center flex flex-col items-center gap-3">
                    <p className="text-sm text-on-surface-variant">
                      You have not placed any orders yet.
                    </p>
                    <Link
                      href="/collections"
                      className="rounded-full bg-primary text-on-primary px-6 py-2.5 text-xs font-semibold"
                    >
                      Start Shopping
                    </Link>
                  </div>
                ) : (
                  orders.map((ord) => (
                    <article
                      key={ord.id}
                      className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 sm:p-6 flex flex-col gap-4 shadow-[var(--shadow-bloom)]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant/60 pb-3">
                        <div>
                          <div className="font-mono text-sm font-semibold text-primary">
                            #{ord.order_number}
                          </div>
                          <div className="text-xs text-on-surface-variant mt-0.5">
                            Placed on {new Date(ord.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-semibold">
                          <span className={`rounded-full border px-2.5 py-0.5 ${STATUS_BADGE[ord.order_status] ?? "bg-surface-container text-foreground border-outline-variant"}`}>
                            {ord.order_status}
                          </span>
                          <span className={`rounded-full border px-2.5 py-0.5 ${STATUS_BADGE[ord.payment_status] ?? "bg-surface-container text-foreground border-outline-variant"}`}>
                            Payment: {ord.payment_status}
                          </span>
                          <span className="text-sm text-primary ml-1">
                            {ord.total_amount_display}
                          </span>
                        </div>
                      </div>

                      {/* Line Items */}
                      <ul className="flex flex-col gap-2.5">
                        {ord.items.map((item) => (
                          <li key={item.id} className="flex items-center gap-3 text-xs">
                            {item.product_image && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.product_image}
                                alt=""
                                className="w-12 h-14 rounded-lg object-cover object-top border border-outline-variant shrink-0"
                              />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="font-semibold text-foreground truncate">
                                {item.product_name}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-on-surface-variant mt-0.5">
                                {item.color_hex && (
                                  <span
                                    style={{ backgroundColor: item.color_hex }}
                                    className="w-3 h-3 rounded-full border border-outline-variant"
                                  />
                                )}
                                {item.variant_label && <span>{item.variant_label}</span>}
                                <span>&times; {item.quantity}</span>
                              </div>
                            </div>
                            <span className="font-mono font-semibold text-primary shrink-0">
                              {item.total_price_display}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {/* Shipping & India Post Tracking */}
                      <div className="rounded-xl bg-surface-container-low p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="text-on-surface-variant">
                          <span className="font-semibold text-foreground">Deliver to: </span>
                          {ord.shipping_address.address_line_1}, {ord.shipping_address.city},{" "}
                          {ord.shipping_address.state} — {ord.shipping_address.pincode}
                        </div>
                        {ord.tracking_number ? (
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-primary font-semibold">
                              {ord.courier_name || "Courier"}: {ord.tracking_number}
                            </span>
                            {ord.tracking_url && (
                              <a
                                href={ord.tracking_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-full bg-primary text-on-primary px-3 py-1 font-semibold hover:bg-burgundy-hover"
                              >
                                Track Parcel &nearr;
                              </a>
                            )}
                          </div>
                        ) : (
                          <span className="text-on-surface-variant italic">
                            Tracking number will appear once dispatched.
                          </span>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </section>
            )}

            {/* ADDRESSES TAB */}
            {tab === "addresses" && (
              <section className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-xl font-semibold text-primary">
                    Saved Delivery Addresses
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      resetAddrForm();
                      setShowAddrForm(true);
                    }}
                    className="rounded-full bg-primary text-on-primary hover:bg-burgundy-hover px-5 py-2 text-xs font-semibold"
                  >
                    + Add Address
                  </button>
                </div>

                {showAddrForm && (
                  <form
                    onSubmit={handleSaveAddress}
                    className="rounded-2xl border border-champagne-gold bg-surface-container-lowest p-5 grid grid-cols-1 sm:grid-cols-2 gap-3"
                  >
                    {addrMsg && (
                      <div className="sm:col-span-2 rounded-xl bg-error-container text-on-error-container px-3.5 py-2 text-xs">
                        {addrMsg}
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <label htmlFor="addr-l1" className="block text-xs font-semibold text-on-surface-variant mb-1">
                        Address Line 1
                      </label>
                      <input
                        id="addr-l1"
                        required
                        value={line1}
                        onChange={(e) => setLine1(e.target.value)}
                        className="w-full h-10 rounded-xl border border-outline-variant bg-background px-3 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="addr-l2" className="block text-xs font-semibold text-on-surface-variant mb-1">
                        Landmark / Area (Optional)
                      </label>
                      <input
                        id="addr-l2"
                        value={line2}
                        onChange={(e) => setLine2(e.target.value)}
                        className="w-full h-10 rounded-xl border border-outline-variant bg-background px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="addr-city" className="block text-xs font-semibold text-on-surface-variant mb-1">
                        City
                      </label>
                      <input
                        id="addr-city"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full h-10 rounded-xl border border-outline-variant bg-background px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="addr-state" className="block text-xs font-semibold text-on-surface-variant mb-1">
                        State
                      </label>
                      <input
                        id="addr-state"
                        required
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        className="w-full h-10 rounded-xl border border-outline-variant bg-background px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="addr-pin" className="block text-xs font-semibold text-on-surface-variant mb-1">
                        6-Digit Pincode
                      </label>
                      <input
                        id="addr-pin"
                        required
                        pattern="[0-9]{6}"
                        maxLength={6}
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value)}
                        className="w-full h-10 rounded-xl border border-outline-variant bg-background px-3 text-sm font-mono"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium self-end pb-2">
                      <input
                        type="checkbox"
                        checked={isDefault}
                        onChange={(e) => setIsDefault(e.target.checked)}
                        className="w-4 h-4 accent-primary"
                      />
                      Set as default delivery address
                    </label>
                    <div className="sm:col-span-2 flex gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={savingAddr}
                        className="rounded-full bg-primary text-on-primary px-6 py-2 text-xs font-semibold disabled:opacity-60"
                      >
                        {savingAddr ? "Saving…" : editAddrId ? "Update Address" : "Save Address"}
                      </button>
                      <button
                        type="button"
                        onClick={resetAddrForm}
                        className="rounded-full border border-outline-variant px-5 py-2 text-xs font-semibold text-foreground"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {addresses.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-champagne-gold bg-surface-container-low p-8 text-center text-sm text-on-surface-variant">
                    No saved addresses yet. Add one for faster checkout.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {addresses.map((a) => (
                      <article
                        key={a.id}
                        className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 flex flex-col gap-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-sm leading-6">
                            <div className="font-semibold text-foreground">{a.address_line_1}</div>
                            {a.address_line_2 && (
                              <div className="text-on-surface-variant">{a.address_line_2}</div>
                            )}
                            <div className="text-on-surface-variant">
                              {a.city}, {a.state} — <span className="font-mono">{a.pincode}</span>
                            </div>
                          </div>
                          {a.is_default && (
                            <span className="rounded-full bg-success-container text-on-success-container px-2.5 py-0.5 text-[11px] font-semibold shrink-0">
                              Default
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs font-semibold pt-2 border-t border-outline-variant/60">
                          <button type="button" onClick={() => openEditAddr(a)} className="text-primary hover:underline">
                            Edit
                          </button>
                          {!a.is_default && (
                            <button type="button" onClick={() => handleSetDefaultAddress(a)} className="text-secondary hover:underline">
                              Make Default
                            </button>
                          )}
                          <button type="button" onClick={() => handleDeleteAddress(a.id)} className="text-error hover:underline ml-auto">
                            Delete
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* WISHLIST TAB */}
            {tab === "wishlist" && (
              <section>
                {wishlist.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-champagne-gold bg-surface-container-low p-10 text-center flex flex-col items-center gap-3">
                    <p className="text-sm text-on-surface-variant">
                      No saved favourites yet. Tap the heart icon on any saree or Chudithar set!
                    </p>
                    <Link
                      href="/collections"
                      className="rounded-full bg-primary text-on-primary px-6 py-2.5 text-xs font-semibold"
                    >
                      Browse Collections
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {wishlist.map((p) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        wishlisted
                        onToggleWishlist={handleRemoveWishlist}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ENQUIRIES TAB */}
            {tab === "enquiries" && (
              <section className="flex flex-col gap-4">
                {enquiries.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-champagne-gold bg-surface-container-low p-10 text-center flex flex-col items-center gap-3">
                    <p className="text-sm text-on-surface-variant">
                      No enquiries submitted while signed in yet.
                    </p>
                    <Link
                      href="/support"
                      className="rounded-full bg-primary text-on-primary px-6 py-2.5 text-xs font-semibold"
                    >
                      Contact Support
                    </Link>
                  </div>
                ) : (
                  enquiries.map((eq) => (
                    <article
                      key={eq.id}
                      className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 flex flex-col gap-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-headline text-lg font-semibold text-primary">
                          {eq.subject}
                        </h3>
                        <span className="rounded-full bg-surface-container-low border border-outline-variant px-2.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                          {eq.status}
                        </span>
                      </div>
                      <p className="text-sm text-on-surface-variant">{eq.message}</p>
                      {eq.admin_reply && (
                        <div className="rounded-xl bg-success-container/60 border border-success/25 p-3.5 text-xs text-foreground">
                          <div className="font-semibold text-on-success-container mb-1">
                            Lunara Boutique Reply
                          </div>
                          <p>{eq.admin_reply}</p>
                        </div>
                      )}
                    </article>
                  ))
                )}
              </section>
            )}

            {/* PROFILE TAB */}
            {tab === "profile" && (
              <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5">
                  <div className="text-xs font-semibold text-on-surface-variant">Mobile</div>
                  <div className="font-mono text-sm text-foreground mt-1">
                    {user.phone || "Not added"}
                  </div>
                </div>
                <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5">
                  <div className="text-xs font-semibold text-on-surface-variant">
                    Style Preference
                  </div>
                  <div className="text-sm font-semibold text-foreground mt-1">
                    {user.gender || "Unspecified"}
                  </div>
                </div>
                <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5">
                  <div className="text-xs font-semibold text-on-surface-variant">Member Since</div>
                  <div className="font-mono text-sm text-foreground mt-1">
                    {user.created_at ? new Date(user.created_at).toLocaleDateString("en-IN") : "—"}
                  </div>
                </div>
              </section>
            )}
          </div>
        );
      }}
    </StorefrontShell>
  );
}
