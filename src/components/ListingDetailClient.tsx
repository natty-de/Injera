"use client";

import Link from "next/link";
import { useState } from "react";
import { ListingArt } from "@/components/ListingArt";
import { ListingCard } from "@/components/ListingCard";
import { MessageModal } from "@/components/MessageModal";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import {
  CATEGORY_MAP,
  getReviewsForListing,
  getSellerById,
  REGIONS,
  SAMPLE_LISTINGS,
} from "@/lib/data";
import {
  buildOrderMessage,
  formatFulfillment,
  formatPrice,
  formatShortDate,
} from "@/lib/format";
import { getText } from "@/lib/i18n";
import { useMarketplace } from "@/lib/store";
import type { Listing } from "@/lib/types";

interface ListingDetailClientProps {
  listing: Listing;
}

export function ListingDetailClient({ listing }: ListingDetailClientProps) {
  const { locale, isSaved, toggleSaved, addToBag, hydrated } = useMarketplace();
  const t = getText(locale);

  const [qty, setQty] = useState(1);
  const [fulfillmentChoice, setFulfillmentChoice] = useState<"pickup" | "delivery">(
    listing.fulfillment === "delivery" ? "delivery" : "pickup"
  );
  const [msgOpen, setMsgOpen] = useState(false);

  const saved = hydrated && isSaved(listing.id);
  const category = CATEGORY_MAP[listing.category];
  const region = REGIONS[listing.region];
  const seller = getSellerById(listing.sellerId);
  const reviews = getReviewsForListing(listing.id);
  const related = SAMPLE_LISTINGS.filter(
    (item) => item.region === listing.region && item.id !== listing.id
  ).slice(0, 3);

  const messageDraft = buildOrderMessage({
    sellerName: listing.sellerName,
    items: [
      {
        title: listing.title,
        quantity: qty,
        price: listing.price,
        unit: listing.unit,
      },
    ],
    region: listing.region,
    fulfillment: fulfillmentChoice,
    total: listing.price * qty,
  });

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 sm:px-6 sm:pt-10">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <Link href="/home" className="hover:text-foreground transition-colors">
            ← {t.backToMarket}
          </Link>
          <span aria-hidden="true">/</span>
          <span>{locale === "am" ? category.labelAm : category.label}</span>
          <span aria-hidden="true">/</span>
          <span className="text-foreground font-medium truncate max-w-[200px] sm:max-w-none">
            {listing.title}
          </span>
        </nav>

        {/* Main 2-column showcase */}
        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          {/* Art panel */}
          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl border border-border-subtle">
              <ListingArt kind={listing.art} className="h-full w-full" />
              <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap gap-2">
                <span className="rounded-full bg-background/92 px-3 py-1 font-mono text-xs font-bold text-foreground">
                  {region.code} · {region.currencySymbol}
                </span>
                {listing.badge && (
                  <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-ink">
                    {listing.badge}
                  </span>
                )}
              </div>
            </div>

            {/* Trust strip under artwork */}
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-border-subtle bg-surface p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Area
                </p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {listing.city}
                  {listing.neighborhood ? ` · ${listing.neighborhood}` : ""}
                </p>
              </div>
              <div className="rounded-2xl border border-border-subtle bg-surface p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Handover
                </p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {formatFulfillment(listing.fulfillment)}
                </p>
              </div>
              <div className="col-span-2 rounded-2xl border border-border-subtle bg-surface p-3.5 sm:col-span-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Chat App
                </p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {listing.contactApp}
                </p>
              </div>
            </div>
          </div>

          {/* Info & actions */}
          <div className="flex flex-col lg:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              {locale === "am" ? category.labelAm : category.label} · {region.name}
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              {listing.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-baseline gap-2.5">
              <span className="text-3xl font-bold tracking-tight text-foreground">
                {formatPrice(listing.price, listing.region)}
              </span>
              <span className="text-sm text-muted">{listing.unit}</span>
            </div>

            <p className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-accent-soft px-3.5 py-1 text-xs font-semibold text-foreground">
              <span>{listing.schedule}</span>
            </p>

            <p className="mt-5 text-base leading-relaxed text-muted">
              {listing.description}
            </p>

            {/* Fulfillment selector */}
            <div className="mt-6 rounded-2xl border border-border-subtle bg-surface p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {t.fulfillmentLabel}
                  </p>
                  <div className="mt-2 inline-flex rounded-full border border-border-subtle bg-background p-1">
                    {(listing.fulfillment === "pickup" || listing.fulfillment === "both") && (
                      <button
                        type="button"
                        onClick={() => setFulfillmentChoice("pickup")}
                        className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          fulfillmentChoice === "pickup"
                            ? "bg-foreground text-background"
                            : "text-muted hover:text-foreground"
                        }`}
                      >
                        {t.pickup}
                      </button>
                    )}
                    {(listing.fulfillment === "delivery" || listing.fulfillment === "both") && (
                      <button
                        type="button"
                        onClick={() => setFulfillmentChoice("delivery")}
                        className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          fulfillmentChoice === "delivery"
                            ? "bg-foreground text-background"
                            : "text-muted hover:text-foreground"
                        }`}
                      >
                        {t.delivery}
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {t.quantity}
                  </p>
                  <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-border-subtle bg-background px-2 py-1">
                    <button
                      type="button"
                      onClick={() => setQty((n) => Math.max(1, n - 1))}
                      aria-label="Decrease quantity"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold hover:bg-surface cursor-pointer"
                    >
                      −
                    </button>
                    <span className="min-w-5 text-center text-sm font-semibold">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQty((n) => n + 1)}
                      aria-label="Increase quantity"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold hover:bg-surface cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => addToBag(listing.id, qty, fulfillmentChoice)}
                  className="flex-1 min-w-[160px] rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90 cursor-pointer"
                >
                  {t.addToBag} · {formatPrice(listing.price * qty, listing.region)}
                </button>
                <button
                  type="button"
                  onClick={() => setMsgOpen(true)}
                  className="rounded-full border border-border-subtle bg-background px-5 py-3 text-sm font-semibold text-foreground hover:border-accent cursor-pointer"
                >
                  {t.messageSeller}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSaved(listing.id)}
                  aria-label={saved ? t.saved : t.save}
                  aria-pressed={saved}
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border-subtle transition-colors cursor-pointer ${
                    saved
                      ? "bg-foreground text-background"
                      : "bg-background text-foreground hover:border-accent"
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill={saved ? "currentColor" : "none"}
                    stroke="currentColor"
                    strokeWidth="2"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8Z" />
                  </svg>
                </button>
              </div>
              <p className="mt-3 text-xs text-muted">
                No online payment charged here — confirm pickup or courier straight with the seller.
              </p>
            </div>

            {/* Item details */}
            {listing.details.length > 0 && (
              <div className="mt-6">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
                  {t.details}
                </h2>
                <ul className="mt-3 space-y-2 text-sm text-foreground">
                  {listing.details.map((detail) => (
                    <li key={detail} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      <span>{detail}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Seller trust card */}
            <div className="mt-6 rounded-2xl border border-border-subtle bg-surface p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-foreground text-sm font-bold text-background">
                    {seller?.initials ?? listing.sellerName.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-semibold text-foreground">
                        {listing.sellerName}
                      </span>
                      {listing.sellerVerified && (
                        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-foreground">
                          {t.verifiedSeller}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted">
                      {seller
                        ? `★ ${seller.rating.toFixed(1)} (${seller.reviewCount}) · ${seller.responseTime}`
                        : `${t.communitySeller} · ${listing.city}`}
                    </p>
                  </div>
                </div>
                {seller && (
                  <Link
                    href={`/sellers/${seller.id}`}
                    className="shrink-0 rounded-full border border-border-subtle bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-accent"
                  >
                    View shop
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Verified reviews */}
        {reviews.length > 0 && (
          <section className="mt-14">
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

        {/* More in this region */}
        {related.length > 0 && (
          <section className="mt-14">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {t.moreInRegion} {locale === "am" ? region.nameAm : region.name}
            </h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((item) => (
                <ListingCard key={item.id} listing={item} />
              ))}
            </div>
          </section>
        )}
      </main>

      {msgOpen && (
        <MessageModal
          open
          onClose={() => setMsgOpen(false)}
          sellerName={listing.sellerName}
          contactApp={listing.contactApp}
          contactHandle={listing.contactHandle}
          initialMessage={messageDraft}
        />
      )}

      <SiteFooter />
    </div>
  );
}
