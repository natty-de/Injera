import { Suspense } from "react";
import { ShopClient } from "@/components/ShopClient";

export default function ShopPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background p-8">
          <div className="mx-auto h-96 max-w-7xl animate-pulse rounded-[2rem] bg-surface" />
        </div>
      }
    >
      <ShopClient />
    </Suspense>
  );
}
