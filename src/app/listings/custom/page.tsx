"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ListingDetailClient } from "@/components/ListingDetailClient";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { useMarketplace } from "@/lib/store";

function CustomListingContent() {
  const params = useSearchParams();
  const id = params.get("id");
  const { allListings, hydrated } = useMarketplace();

  if (!hydrated) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-12 sm:px-6">
          <div className="h-72 animate-pulse rounded-3xl bg-surface" />
        </main>
        <SiteFooter />
      </div>
    );
  }

  const listing = id ? allListings.find((item) => item.id === id) : undefined;

  if (!listing) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <SiteHeader />
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-6 py-20 text-center">
          <h1 className="text-2xl font-bold text-foreground">Listing not found</h1>
          <p className="mt-2 text-sm text-muted">
            This browser-saved listing may have been removed.
          </p>
          <Link
            href="/home"
            className="mt-6 rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90"
          >
            Back to market
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return <ListingDetailClient listing={listing} />;
}

export default function CustomListingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background" />
      }
    >
      <CustomListingContent />
    </Suspense>
  );
}
