import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountPanel } from "@/components/auth/AccountPanel";

export const metadata: Metadata = {
  title: "My Account — Orders, Addresses & Wishlist | Lunara Fashion",
  description:
    "Track India Post & courier deliveries, manage saved addresses, view wishlisted weaves, and review boutique enquiries.",
};

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-sm text-on-surface-variant">
          Loading account…
        </div>
      }
    >
      <AccountPanel />
    </Suspense>
  );
}
