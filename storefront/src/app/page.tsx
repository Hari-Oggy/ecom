import type { Metadata } from "next";
import { HomeStorefront } from "@/components/home/HomeStorefront";

export const metadata: Metadata = {
  title: "Lunara Fashion — Handwoven Silks, Chanderi & Bespoke Fabrics",
  description:
    "Discover authentic Banarasi silks, Kanchipuram weaves, rose Chanderi, and exact cut-length boutique fabrics crafted for timeless grace.",
};

export default function HomePage() {
  return <HomeStorefront />;
}
