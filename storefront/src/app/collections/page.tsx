import type { Metadata } from "next";
import { Suspense } from "react";
import { CollectionsView } from "@/components/catalog/CollectionsView";

export const metadata: Metadata = {
  title: "Collections — Sarees, Chudithar & Boutique Fabrics | Lunara Fashion",
  description:
    "Browse handwoven sarees, 3-piece unstitched Chudithar sets, Banarasi silk, Chanderi, and exact cut-length boutique fabrics.",
};

export default function CollectionsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-sm text-on-surface-variant">
          Loading collections…
        </div>
      }
    >
      <CollectionsView />
    </Suspense>
  );
}
