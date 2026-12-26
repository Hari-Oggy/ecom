import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductDetailView } from "@/components/catalog/ProductDetailView";

export const metadata: Metadata = {
  title: "Weave Details | Lunara Fashion",
  description:
    "Inspect authentic handloom fabric dimensions, colour swatches, cut-length pricing, and verified customer reviews.",
};

async function ProductSlugLoader({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ProductDetailView slug={slug} />;
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-sm text-on-surface-variant">
          Loading weave details…
        </div>
      }
    >
      <ProductSlugLoader params={params} />
    </Suspense>
  );
}
