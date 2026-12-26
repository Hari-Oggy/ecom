import type { Metadata } from "next";
import { CheckoutView } from "@/components/commerce/CheckoutView";

export const metadata: Metadata = {
  title: "Checkout | Lunara Fashion",
  description: "Complete your Lunara Fashion order securely via UPI or Cash on Delivery.",
};

export default function CheckoutPage() {
  return <CheckoutView />;
}
