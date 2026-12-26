import type { Metadata } from "next";
import { SupportPoliciesView } from "@/components/support/SupportPoliciesView";

export const metadata: Metadata = {
  title: "Support & Legal Policies | Lunara Fashion",
  description:
    "Contact the Lunara Fashion desk and read our Privacy Policy, Terms & Conditions, and Return & Refund Policy.",
};

export default function SupportPage() {
  return <SupportPoliciesView initialTab="returns" heading="Support & Legal Policies" />;
}
