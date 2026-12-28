"use client";

import Link from "next/link";
import { useState } from "react";
import { ListingCard } from "@/components/ListingCard";
import { MessageModal } from "@/components/MessageModal";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getReviewsForSeller, REGIONS, SAMPLE_LISTINGS } from "@/lib/data";
import { formatShortDate } from "@/lib/format";
import { getText } from "@/lib/i18n";
import { useMarketplace } from "@/lib/store";
import type { Seller } from "@/lib/types";

interface SellerProfileClientProps {
  seller: Seller;
}

export function SellerProfileClient({ seller }: SellerProfileClientProps) {
  const { locale } = useMarketplace();
  const t = getText(locale);
  const [msgOpen, setMsgOpen] = useState(false);

  const region = REGIONS[seller.region];
  const listings = SAMPLE_LISTINGS.filter((item) => item.sellerId === seller.id);
  const reviews = getReviewsForSeller(seller.id);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 sm:px-6 sm:pt-12">
        <Link href="/home" className="text-xs font-medium text-muted hover:text-foreground">
          ← {t.backToMarket}
        </Link>

        {/* Seller header card */}
        <section className="mt-5 rounded-3xl border border-border-subtle bg-surface p-6 sm:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-foreground text-xl font-bold text-background">
                {seller.initials}
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                    {seller.name}
                  </h1>
                  {seller.verified && (
                    <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-ink">
                      {t.verifiedSeller}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted">
                  {seller.city}, {region.name} · Since {seller.memberSince} ·{" "}
                  {seller.responseTime}
                </p>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-foreground">
                  {seller.story}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {seller.specialties.map((spec) => (
                    <span
                      key={spec}
                      className="rounded-full border border-border-subtle bg-background px-2.5 py-0.5 text-xs font-medium text-foreground"
                    >
                      {spec}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-start gap-3 md:items-end">
              <div className="rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm">
                <span className="font-bold text-foreground">
                  ★ {seller.rating.toFixed(1)}
                </span>{" "}
                <span className="text-muted">({seller.reviewCount} reviews)</span>
              </div>
              <button
                type="button"
                onClick={() => setMsgOpen(true)}
                className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
              >
                {t.messageSeller} ({seller.contactApp})
              </button>
            </div>
          </div>
        </section>

        {/* Seller listings */}
        <section className="mt-12">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Items from {seller.name} ({listings.length})
          </h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        </section>

        {/* Reviews */}
        {reviews.length > 0 && (
          <section className="mt-12">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {t.reviews} ({reviews.length})
            </h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-2xl border border-border-subtle bg-surface p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {rev.author}{" "}
                      <span className="font-normal text-muted">· {rev.city}</span>
                    </p>
                    <span className="text-xs font-semibold text-foreground">
                      {"★".repeat(rev.rating)} · {formatShortDate(rev.date)}
                    </span>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-muted">
                    {rev.comment}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {rev.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-background px-2.5 py-0.5 text-[11px] font-medium text-foreground"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>

      {msgOpen && (
        <MessageModal
          open
          onClose={() => setMsgOpen(false)}
          sellerName={seller.name}
          contactApp={seller.contactApp}
          contactHandle={seller.contactHandle}
          initialMessage={`Selam ${seller.name},\n\nI saw your shop on Injera and wanted to ask about availability this week. Thank you!`}
        />
      )}

      <SiteFooter />
    </div>
  );
}
