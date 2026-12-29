import { Suspense } from "react";
import { StoreDetailClient } from "@/components/StoreDetailClient";

export default function StorePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background p-8">
          <div className="mx-auto h-96 max-w-6xl animate-pulse rounded-[2rem] bg-surface" />
        </div>
      }
    >
      <StoreDetailClient />
    </Suspense>
  );
}
