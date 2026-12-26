import type { Metadata } from "next";
import { SupportPoliciesView } from "@/components/support/SupportPoliciesView";

export const metadata: Metadata = {
  title: "Privacy Policy | Lunara Fashion",
  description: "How Lunara Fashion protects your customer data and order information.",
};

export default function PrivacyPage() {
  return <SupportPoliciesView initialTab="privacy" heading="Privacy Policy" />;
}
