"use client";

import { useRouter } from "next/navigation";
import { AuthEditorialShell } from "@/components/auth/AuthEditorialShell";
import { ForgotPasswordFlow } from "@/components/auth/ForgotPasswordFlow";

export default function ForgotPasswordPage() {
  const router = useRouter();

  return (
    <AuthEditorialShell
      heroImage="/images/hero_rose_chanderi.jpg"
      heroAlt="Lunara Fashion boutique lookbook"
      badge="Account Recovery"
      headline="Restore Access In A Few Simple Steps"
      description="Verify your email with a single-use 6-digit code to securely reset your Lunara Fashion password."
    >
      <ForgotPasswordFlow onBackToSignIn={() => router.push("/login")} />
    </AuthEditorialShell>
  );
}
