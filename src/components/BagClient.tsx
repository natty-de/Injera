"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ListingArt } from "@/components/ListingArt";
import { listingHref } from "@/components/ListingCard";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { buildOrderMessage, formatPrice, formatShortDate } from "@/lib/format";
import { getText } from "@/lib/i18n";
import { useMarketplace } from "@/lib/store";
import type { Listing, RegionCode } from "@/lib/types";

interface SellerGroup {
  sellerId: string;
  sellerName: string;
  region: RegionCode;
  contactApp: Listing["contactApp"];
  contactHandle: string;
  entries: {
    listing: Listing;
    quantity: number;
    fulfillmentChoice: "pickup" | "delivery";
  }[];
  subtotal: number;
}

export function BagClient() {
  const {
    hydrated,
    locale,
    bag,
    allListings,
    updateBagQty,
    updateBagFulfillment,
    removeFromBag,
    clearSellerFromBag,
    sentRequests,
    addSentRequest,
    showToast,
  } = useMarketplace();
  const t = getText(locale);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const groups = useMemo<SellerGroup[]>(() => {
    const map = new Map<string, SellerGroup>();
    for (const bagItem of bag) {
      const listing = allListings.find((l) => l.id === bagItem.listingId);
      if (!listing) continue;
      let group = map.get(listing.sellerId);
      if (!group) {
        group = {
          sellerId: listing.sellerId,
          sellerName: listing.sellerName,
          region: listing.region,
          contactApp: listing.contactApp,
          contactHandle: listing.contactHandle,
          entries: [],
          subtotal: 0,
        };
        map.set(listing.sellerId, group);
      }
      group.entries.push({
        listing,
        quantity: bagItem.quantity,
        fulfillmentChoice: bagItem.fulfillmentChoice,
      });
      group.subtotal += listing.price * bagItem.quantity;
    }
    return Array.from(map.values());
  }, [bag, allListings]);

  async function handleCopy(group: SellerGroup) {
    const fulfillment = group.entries.some((e) => e.fulfillmentChoice === "delivery")
      ? "delivery"
      : "pickup";
    const text = buildOrderMessage({
      sellerName: group.sellerName,
      region: group.region,
      fulfillment,
      total: group.subtotal,
      note: notes[group.sellerId] ?? "",
      items: group.entries.map((e) => ({
        title: e.listing.title,
        quantity: e.quantity,
        price: e.listing.price,
        unit: e.listing.unit,
      })),
    });

    try {
      await navigator.clipboard.writeText(text);
      showToast(t.copied);
    } catch {
      showToast("Copy blocked — please copy manually.");
    }
  }

  function handleMarkSent(group: SellerGroup) {
    const fulfillment = group.entries.some((e) => e.fulfillmentChoice === "delivery")
      ? "delivery"
      : "pickup";
    addSentRequest({
      id: `req-${Date.now()}`,
      sellerId: group.sellerId,
      sellerName: group.sellerName,
      region: group.region,
      contactApp: group.contactApp,
      contactHandle: group.contactHandle,
      fulfillmentChoice: fulfillment,
      items: group.entries.map((e) => ({
        title: e.listing.title,
        quantity: e.quantity,
        price: e.listing.price,
        unit: e.listing.unit,
      })),
      total: group.subtotal,
      note: notes[group.sellerId] ?? "",
      sentAt: new Date().toISOString(),
    });
    clearSellerFromBag(group.sellerId);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-8 sm:px-6 sm:pt-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">
              {t.bagTitle}
            </h1>
            <p className="mt-2 text-sm text-muted">{t.bagNotice}</p>
          </div>
          <Link
            href="/home"
            className="shrink-0 text-sm font-semibold text-foreground underline underline-offset-4 hover:opacity-75"
          >
            ← {t.navHome}
          </Link>
        </div>

        {!hydrated ? (
          <div className="mt-8 h-40 animate-pulse rounded-3xl bg-surface" />
        ) : groups.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed border-border-subtle bg-surface/60 px-6 py-16 text-center">
            <h2 className="text-lg font-semibold text-foreground">{t.bagEmpty}</h2>
            <p className="mt-2 text-sm text-muted">{t.bagEmptySub}</p>
            <Link
              href="/home"
              className="mt-6 inline-flex rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90"
            >
              {t.bagBrowse}
            </Link>
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            {groups.map((group) => (
              <section
                key={group.sellerId}
                className="rounded-3xl border border-border-subtle bg-surface p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">
                      {group.sellerName}
                    </h2>
                    <p className="text-xs text-muted">
                      {group.contactApp} · {group.contactHandle}
                    </p>
                  </div>
                  <span className="rounded-full bg-accent-soft px-3 py-1 font-mono text-xs font-bold text-foreground">
                    {group.region}
                  </span>
                </div>

                <ul className="divide-y divide-border-subtle">
                  {group.entries.map(({ listing, quantity, fulfillmentChoice }) => (
                    <li
                      key={listing.id}
                      className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Link
                          href={listingHref(listing)}
                          className="h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-border-subtle"
                        >
                          <ListingArt kind={listing.art} className="h-full w-full" />
                        </Link>
                        <div className="min-w-0">
                          <Link
                            href={listingHref(listing)}
                            className="block truncate text-sm font-semibold text-foreground hover:underline"
                          >
                            {listing.title}
                          </Link>
                          <p className="text-xs text-muted">
                            {formatPrice(listing.price, listing.region)} · {listing.unit}
                          </p>
                          {listing.fulfillment === "both" && (
                            <div className="mt-1.5 inline-flex gap-1">
                              {(["pickup", "delivery"] as const).map((mode) => (
                                <button
                                  key={mode}
                                  type="button"
                                  onClick={() => updateBagFulfillment(listing.id, mode)}
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium cursor-pointer ${
                                    fulfillmentChoice === mode
                                      ? "bg-foreground text-background"
                                      : "bg-background text-muted hover:text-foreground"
                                  }`}
                                >
                                  {mode === "pickup" ? t.pickup : t.delivery}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <div className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-background px-2 py-0.5">
                          <button
                            type="button"
                            onClick={() => updateBagQty(listing.id, quantity - 1)}
                            aria-label="Decrease quantity"
                            className="h-6 w-6 rounded-full text-sm font-bold hover:bg-surface cursor-pointer"
                          >
                            −
                          </button>
                          <span className="min-w-5 text-center text-sm font-semibold">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateBagQty(listing.id, quantity + 1)}
                            aria-label="Increase quantity"
                            className="h-6 w-6 rounded-full text-sm font-bold hover:bg-surface cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                        <span className="min-w-20 text-right text-sm font-bold text-foreground">
                          {formatPrice(listing.price * quantity, listing.region)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFromBag(listing.id)}
                          aria-label={`Remove ${listing.title}`}
                          className="text-xs font-medium text-muted hover:text-foreground cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 border-t border-border-subtle pt-4">
                  <textarea
                    value={notes[group.sellerId] ?? ""}
                    onChange={(e) =>
                      setNotes((prev) => ({
                        ...prev,
                        [group.sellerId]: e.target.value,
                      }))
                    }
                    rows={2}
                    placeholder={t.bagNotePlaceholder}
                    className="w-full rounded-2xl border border-border-subtle bg-background p-3 text-sm text-foreground placeholder:text-muted/80 focus:border-accent focus:outline-none"
                  />

                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs text-muted">{t.bagSubtotal}</p>
                      <p className="text-2xl font-bold tracking-tight text-foreground">
                        {formatPrice(group.subtotal, group.region)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(group)}
                        className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
                      >
                        {t.copyMessage} ({group.contactApp})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMarkSent(group)}
                        className="rounded-full border border-border-subtle bg-background px-4 py-2.5 text-sm font-semibold text-foreground hover:border-accent cursor-pointer"
                      >
                        {t.markSent}
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            ))}
          </div>
        )}

        {/* Logged requests tracker */}
        {hydrated && sentRequests.length > 0 && (
          <section className="mt-14">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {t.sentTitle} ({sentRequests.length})
            </h2>
            <div className="mt-4 space-y-3">
              {sentRequests.map((req) => (
                <article
                  key={req.id}
                  className="rounded-2xl border border-border-subtle bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {req.sellerName} · {req.contactApp}
                      </p>
                      <p className="text-xs text-muted">
                        {formatShortDate(req.sentAt)} ·{" "}
                        {req.fulfillmentChoice === "pickup" ? t.pickup : t.delivery}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                        Sent (demo)
                      </span>
                      <span className="text-sm font-bold text-foreground">
                        {formatPrice(req.total, req.region)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    {req.items.map((i) => `${i.quantity}× ${i.title}`).join(" · ")}
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
