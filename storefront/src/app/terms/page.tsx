import type { Metadata } from "next";
import { SupportPoliciesView } from "@/components/support/SupportPoliciesView";

export const metadata: Metadata = {
  title: "Terms & Return Policy | Lunara Fashion",
  description:
    "Terms of ordering, cut-length fabric policies, UPI verification, and India Post delivery terms.",
};

export default function TermsPage() {
  return <SupportPoliciesView initialTab="terms" heading="Terms & Conditions" />;
}
