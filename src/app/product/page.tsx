import { Suspense } from "react";
import { ProductDetailClient } from "@/components/ProductDetailClient";

export default function ProductPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background p-8">
          <div className="mx-auto h-96 max-w-5xl animate-pulse rounded-[2rem] bg-surface" />
        </div>
      }
    >
      <ProductDetailClient />
    </Suspense>
  );
}
