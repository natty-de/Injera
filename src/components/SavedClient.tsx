"use client";

import Link from "next/link";
import { ListingCard } from "@/components/ListingCard";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getText } from "@/lib/i18n";
import { useMarketplace } from "@/lib/store";

export function SavedClient() {
  const { hydrated, locale, savedIds, allListings } = useMarketplace();
  const t = getText(locale);

  const savedListings = savedIds
    .map((id) => allListings.find((item) => item.id === id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 sm:px-6 sm:pt-12">
        <div className="flex items-end justify-between gap-4">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            {t.savedTitle}
          </h1>
          <Link
            href="/home"
            className="text-sm font-semibold text-foreground underline underline-offset-4 hover:opacity-75"
          >
            ← {t.navHome}
          </Link>
        </div>

        {!hydrated ? (
          <div className="mt-8 h-40 animate-pulse rounded-3xl bg-surface" />
        ) : savedListings.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed border-border-subtle bg-surface/60 px-6 py-16 text-center">
            <h2 className="text-lg font-semibold text-foreground">{t.savedEmpty}</h2>
            <p className="mt-2 text-sm text-muted">{t.savedEmptySub}</p>
            <Link
              href="/home"
              className="mt-6 inline-flex rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90"
            >
              {t.bagBrowse}
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {savedListings.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
