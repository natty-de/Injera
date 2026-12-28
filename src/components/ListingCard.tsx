"use client";

import Link from "next/link";
import { ListingArt } from "@/components/ListingArt";
import { CATEGORY_MAP, REGIONS } from "@/lib/data";
import { formatFulfillment, formatPrice } from "@/lib/format";
import { getText } from "@/lib/i18n";
import { useMarketplace } from "@/lib/store";
import type { Listing } from "@/lib/types";

interface ListingCardProps {
  listing: Listing;
}

export function listingHref(listing: Listing): string {
  if (listing.isCustom) {
    return `/listings/custom?id=${encodeURIComponent(listing.id)}`;
  }
  return `/listings/${listing.id}`;
}

export function ListingCard({ listing }: ListingCardProps) {
  const { locale, isSaved, toggleSaved, addToBag, hydrated } = useMarketplace();
  const t = getText(locale);
  const saved = hydrated && isSaved(listing.id);
  const category = CATEGORY_MAP[listing.category];
  const region = REGIONS[listing.region];
  const href = listingHref(listing);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-background transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-md">
      {/* Artwork + overlay pills */}
      <div className="relative aspect-[4/3] w-full overflow-hidden">
        <Link href={href} className="block h-full w-full" aria-label={listing.title}>
          <ListingArt
            kind={listing.art}
            className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>

        {/* Top-left badges */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-background/92 px-2.5 py-0.5 font-mono text-[11px] font-bold text-foreground shadow-xs backdrop-blur-xs">
            {region.code} · {region.currencySymbol}
          </span>
          {listing.badge && (
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-ink shadow-xs">
              {listing.badge}
            </span>
          )}
        </div>

        {/* Save heart */}
        <button
          type="button"
          onClick={() => toggleSaved(listing.id)}
          aria-label={saved ? t.saved : t.save}
          aria-pressed={saved}
          className={`absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle transition-all cursor-pointer ${
            saved
              ? "bg-foreground text-background"
              : "bg-background/90 text-foreground hover:bg-background"
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            fill={saved ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8Z" />
          </svg>
        </button>

        {/* Bottom-left fulfillment pill */}
        <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-background/88 px-2.5 py-0.5 text-[11px] font-medium text-foreground backdrop-blur-xs">
          {formatFulfillment(listing.fulfillment)}
        </span>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-muted">
          <span className="truncate font-medium">
            {locale === "am" ? category.labelAm : category.label}
          </span>
          <span className="shrink-0">
            {listing.city}
            {listing.neighborhood ? ` · ${listing.neighborhood}` : ""}
          </span>
        </div>

        <Link href={href} className="mt-1.5 block">
          <h3 className="text-base font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:underline">
            {listing.title}
          </h3>
        </Link>

        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">
          {listing.schedule}
        </p>

        {/* Price + seller + quick add */}
        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
            <div>
              <p className="text-lg font-bold tracking-tight text-foreground leading-none">
                {formatPrice(listing.price, listing.region)}
              </p>
              <p className="mt-1 text-[11px] text-muted">{listing.unit}</p>
            </div>

            <button
              type="button"
              onClick={() =>
                addToBag(
                  listing.id,
                  1,
                  listing.fulfillment === "delivery" ? "delivery" : "pickup"
                )
              }
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-surface px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-ink cursor-pointer"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span>{t.navBag}</span>
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted">
            <span className="inline-flex min-w-0 items-center gap-1 truncate">
              {listing.sellerVerified && (
                <svg
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="h-3.5 w-3.5 shrink-0 text-accent"
                  aria-label={t.verifiedSeller}
                >
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.7-9.7a.75.75 0 0 0-1.06-1.06L9 10.88 7.36 9.24a.75.75 0 1 0-1.06 1.06l2.17 2.17a.75.75 0 0 0 1.06 0l4.17-4.17Z"
                    clipRule="evenodd"
                  />
                </svg>
              )}
              <span className="truncate">{listing.sellerName}</span>
            </span>

            {!listing.isCustom && (
              <span className="shrink-0 font-medium text-foreground">
                ★ {listing.sellerRating.toFixed(1)}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
