import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthEditorialShell } from "@/components/auth/AuthEditorialShell";
import { SignInForm } from "@/components/auth/SignInForm";

export const metadata: Metadata = {
  title: "Sign In — Lunara Fashion",
  description: "Sign in to your Lunara Fashion account to manage orders, addresses, and wishlists.",
};

export default function LoginPage() {
  return (
    <AuthEditorialShell
      heroImage="/images/hero_rose_chanderi.jpg"
      heroAlt="Woman draped in dusty rose Chanderi silk by Lunara Fashion"
      badge="Boutique Member Atelier"
      headline="Save Your Favourite Weaves & Track Every Cut"
      description="Enjoy express India Post tracking, saved tailoring measurements, and early previews of festive Banarasi editions."
    >
      <Suspense
        fallback={
          <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-6 text-sm text-on-surface-variant text-center">
            Loading sign-in form...
          </div>
        }
      >
        <SignInForm />
      </Suspense>
    </AuthEditorialShell>
  );
}
