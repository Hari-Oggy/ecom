import type { Metadata } from "next";
import { AuthEditorialShell } from "@/components/auth/AuthEditorialShell";
import { SignUpForm } from "@/components/auth/SignUpForm";

export const metadata: Metadata = {
  title: "Create Account — Lunara Fashion",
  description: "Join Lunara Fashion to save favourite weaves, tailoring measurements, and track deliveries.",
};

export default function SignUpPage() {
  return (
    <AuthEditorialShell
      heroImage="/images/hero_banarasi_silk.jpg"
      heroAlt="Woman wearing deep burgundy Banarasi silk saree by Lunara Fashion"
      badge="Join The Atelier"
      headline="Curated Handlooms Tailored To Your Style"
      description="Create your member account with email or Google to unlock saved cut-lengths, wishlist boards, and fast checkout."
    >
      <SignUpForm />
    </AuthEditorialShell>
  );
}
