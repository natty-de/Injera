"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { ContactSellerButtons } from "@/components/ContactSellerButtons";
import { InjeraIcon } from "@/components/InjeraLogo";
import { ReportButton } from "@/components/ReportButton";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import {
  fetchListingById,
  formatFulfillmentLabel,
  formatListingPrice,
  getCategoryFallbackImage,
  getCategoryLabel,
  type ListingRecord,
} from "@/lib/listings";
import { fetchSavedItemIds, toggleSavedItem } from "@/lib/phase4";

export function ProductDetailClient() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id")?.trim() ?? "";

  const { items, addItem, showToast } = useCart();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [item, setItem] = useState<ListingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const isSellerOnly = user?.role === "seller";

  const loadItem = useCallback(async () => {
    if (!id) {
      setItem(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const res = await fetchListingById(id);
    if (!res.ok) {
      setError(res.error);
      setLoading(false);
      return;
    }
    setItem(res.listing);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((u) => {
      if (!active) return;
      setUser(u);
      if (u && id) {
        void fetchSavedItemIds(u.id).then((res) => {
          if (active && res.ok) setSaved(res.ids.includes(id));
        });
      }
    });
    const unsub = subscribeToAuthChanges((u) => {
      if (active) setUser(u);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [id]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadItem(), 0);
    return () => window.clearTimeout(t);
  }, [loadItem]);

  async function handleShare() {
    const url = window.location.href;
    const title = item?.title ?? "Injera item";
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      showToast("Link copied to clipboard!");
    } catch {
      showToast("Could not share link");
    }
  }

  const inCart = item
    ? items.find((i) => i.listing_id === item.id)?.quantity ?? 0
    : 0;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-6 flex items-center justify-between gap-3 text-sm">
          <Link href="/shop" className="font-semibold underline underline-offset-4 hover:opacity-75">
            ← Back to Shop
          </Link>
          {item && (
            <button
              type="button"
              onClick={() => void handleShare()}
              className="rounded-full border border-foreground/20 bg-surface px-4 py-1.5 text-xs font-semibold hover:border-accent cursor-pointer"
            >
              Share
            </button>
          )}
        </div>

        {loading ? (
          <div className="h-96 animate-pulse rounded-[2rem] bg-surface" />
        ) : error ? (
          <div className="rounded-[2rem] border border-accent/40 bg-accent/10 p-10 text-center">
            <h1 className="text-xl font-bold">Couldn&apos;t load item</h1>
            <p className="mt-2 text-sm text-foreground/75">{error}</p>
            <button
              type="button"
              onClick={() => void loadItem()}
              className="mt-5 rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : !item ? (
          <div className="rounded-[2rem] border border-dashed border-foreground/22 bg-surface p-14 text-center">
            <InjeraIcon className="mx-auto h-14 w-14" />
            <h1 className="mt-4 text-2xl font-bold">Item not found</h1>
            <p className="mt-2 text-sm text-foreground/70">
              This item may have been removed or sold out.
            </p>
            <Link
              href="/shop"
              className="mt-6 inline-flex rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink"
            >
              Browse Shop
            </Link>
          </div>
        ) : (
          <article className="grid gap-8 rounded-[2rem] border border-foreground/12 bg-surface p-5 sm:p-8 lg:grid-cols-2">
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-background">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.image_url || getCategoryFallbackImage(item.category)}
                alt={item.title}
                className="h-full w-full object-cover"
              />
              <span className="absolute left-4 top-4 rounded-full bg-[#FBF8F3]/92 px-3 py-1 font-mono text-xs font-bold text-[#231914]">
                {item.region} · {item.city}
              </span>
            </div>

            <div className="flex flex-col">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold uppercase tracking-[0.14em] text-accent">
                  {getCategoryLabel(item.category)}
                </span>
                <span
                  className={`rounded-full px-3 py-1 font-bold ${
                    item.stock_qty <= 0
                      ? "bg-foreground text-background"
                      : item.stock_qty <= 3
                        ? "bg-accent text-accent-ink"
                        : "bg-background text-foreground"
                  }`}
                >
                  {item.stock_qty <= 0
                    ? "Out of stock"
                    : item.stock_qty <= 3
                      ? `Only ${item.stock_qty} left`
                      : `${item.stock_qty} in stock`}
                </span>
              </div>

              <h1 className="mt-2 text-3xl font-bold tracking-tight">{item.title}</h1>
              <p className="mt-3 text-3xl font-bold text-accent">
                {formatListingPrice(item.price, item.region)}{" "}
                <span className="text-sm font-normal text-foreground/65">/ {item.unit}</span>
              </p>

              {item.description && (
                <p className="mt-4 text-sm leading-relaxed text-foreground/80 whitespace-pre-line">
                  {item.description}
                </p>
              )}

              <dl className="mt-6 grid grid-cols-2 gap-3 rounded-2xl border border-foreground/12 bg-background p-4 text-xs">
                <div>
                  <dt className="text-foreground/55">Handover</dt>
                  <dd className="mt-0.5 font-semibold">{formatFulfillmentLabel(item.fulfillment)}</dd>
                </div>
                <div>
                  <dt className="text-foreground/55">Schedule</dt>
                  <dd className="mt-0.5 font-semibold">{item.schedule || "Ask seller"}</dd>
                </div>
                {item.origin && (
                  <div>
                    <dt className="text-foreground/55">Origin</dt>
                    <dd className="mt-0.5 font-semibold">{item.origin}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-foreground/55">Order limit</dt>
                  <dd className="mt-0.5 font-semibold">
                    Max {item.max_per_buyer} per buyer
                  </dd>
                </div>
                {item.freshness_note && (
                  <div>
                    <dt className="text-foreground/55">Freshness</dt>
                    <dd className="mt-0.5 font-semibold">{item.freshness_note}</dd>
                  </div>
                )}
                {item.ingredients && (
                  <div className="col-span-2">
                    <dt className="text-foreground/55">Ingredients</dt>
                    <dd className="mt-0.5 font-semibold">{item.ingredients}</dd>
                  </div>
                )}
              </dl>

              <div className="mt-5 space-y-3 rounded-2xl border border-foreground/12 bg-background px-4 py-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-foreground/55">Sold by</p>
                    <Link
                      href={`/store?id=${encodeURIComponent(item.seller_id)}`}
                      className="font-bold underline underline-offset-4 hover:text-accent"
                    >
                      {item.seller_name || "Visit shop"}
                    </Link>
                  </div>
                  <ReportButton userId={user?.id ?? null} targetType="listing" targetId={item.id} />
                </div>
                <ContactSellerButtons
                  app={item.contact_app}
                  handle={item.contact_handle}
                  message={`Hi! I'm interested in "${item.title}" (${formatListingPrice(item.price, item.region)} / ${item.unit}) on Injera.`}
                />
              </div>

              {!isSellerOnly && (
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={
                      item.stock_qty <= 0 ||
                      inCart >= Math.min(item.stock_qty, item.max_per_buyer)
                    }
                    onClick={() => addItem(item, 1)}
                    className="flex-1 rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-45 cursor-pointer"
                  >
                    {item.stock_qty <= 0
                      ? "Sold out"
                      : inCart >= Math.min(item.stock_qty, item.max_per_buyer)
                        ? item.max_per_buyer < item.stock_qty
                          ? `Limit reached (${item.max_per_buyer} max)`
                          : `Max in cart (${inCart})`
                        : inCart > 0
                          ? `Add another (${inCart} in cart)`
                          : "Add to cart"}
                  </button>
                  <Link
                    href="/checkout"
                    className="rounded-full border border-foreground/20 bg-background px-6 py-3 text-sm font-semibold hover:border-accent"
                  >
                    View Cart
                  </Link>
                  {user && (
                    <button
                      type="button"
                      onClick={() =>
                        void toggleSavedItem(user.id, item.id, saved).then((r) => {
                          if (!r.ok) showToast(r.error);
                          else {
                            setSaved(r.saved);
                            showToast(r.saved ? "Saved item!" : "Removed from saved");
                          }
                        })
                      }
                      className="rounded-full border border-foreground/20 bg-background px-5 py-3 text-sm font-semibold hover:border-accent cursor-pointer"
                    >
                      {saved ? "Saved ★" : "Save ☆"}
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
