import type { Metadata } from "next";
import { CartView } from "@/components/commerce/CartView";

export const metadata: Metadata = {
  title: "Shopping Bag | Lunara Fashion",
  description: "Review your selected sarees, Chudithar sets, and cut-length fabrics before checkout.",
};

export default function CartPage() {
  return <CartView />;
}
