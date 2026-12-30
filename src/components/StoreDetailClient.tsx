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
  fetchActiveListings,
  formatFulfillmentLabel,
  formatListingPrice,
  getCategoryFallbackImage,
  getCategoryLabel,
  type ListingRecord,
} from "@/lib/listings";
import { fetchShopByOwnerId, type ShopRecord } from "@/lib/shops";
import { fetchFollowedShopIds, toggleFollowedShop } from "@/lib/phase4";
import { fetchSellerReviews, replyToReview, type ReviewRecord } from "@/lib/phase5";

export function StoreDetailClient() {
  const searchParams = useSearchParams();
  const sellerId = searchParams.get("id")?.trim() ?? "";

  const { items: cartItems, addItem, showToast } = useCart();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [shop, setShop] = useState<ShopRecord | null>(null);
  const [listings, setListings] = useState<ListingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [following, setFollowing] = useState(false);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [reviewsMissing, setReviewsMissing] = useState(false);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");

  const isSellerOnly = user?.role === "seller";

  const loadStore = useCallback(async () => {
    if (!sellerId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const [shopRes, listingsRes, revRes] = await Promise.all([
      fetchShopByOwnerId(sellerId),
      fetchActiveListings(),
      fetchSellerReviews(sellerId),
    ]);
    if (!listingsRes.ok) {
      setError(listingsRes.error);
      setLoading(false);
      return;
    }
    setListings(listingsRes.listings.filter((l) => l.seller_id === sellerId));
    if (shopRes.ok) setShop(shopRes.shop);
    else setError(shopRes.error);
    if (revRes.ok) setReviews(revRes.reviews);
    else if (revRes.missing) setReviewsMissing(true);
    setLoading(false);
  }, [sellerId]);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((u) => {
      if (!active) return;
      setUser(u);
      if (u && sellerId) {
        void fetchFollowedShopIds(u.id).then((res) => {
          if (active && res.ok) setFollowing(res.ids.includes(sellerId));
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
  }, [sellerId]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadStore(), 0);
    return () => window.clearTimeout(t);
  }, [loadStore]);

  async function handleShare() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: shop?.shop_name ?? "Injera Shop", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      showToast("Shop link copied!");
    } catch {
      showToast("Could not share shop link");
    }
  }

  const storeName =
    shop?.shop_name || listings[0]?.seller_name || "Community Shop";

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-6 flex items-center justify-between gap-3 text-sm">
          <Link href="/shop" className="font-semibold underline underline-offset-4 hover:opacity-75">
            ← All Shops
          </Link>
          {sellerId && (
            <button
              type="button"
              onClick={() => void handleShare()}
              className="rounded-full border border-foreground/20 bg-surface px-4 py-1.5 text-xs font-semibold hover:border-accent cursor-pointer"
            >
              Share shop
            </button>
          )}
        </div>

        {loading ? (
          <div className="h-80 animate-pulse rounded-[2rem] bg-surface" />
        ) : error ? (
          <div className="rounded-[2rem] border border-accent/40 bg-accent/10 p-10 text-center">
            <h1 className="text-xl font-bold">Couldn&apos;t load shop</h1>
            <p className="mt-2 text-sm text-foreground/75">{error}</p>
            <button
              type="button"
              onClick={() => void loadStore()}
              className="mt-5 rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : !sellerId || (!shop && listings.length === 0) ? (
          <div className="rounded-[2rem] border border-dashed border-foreground/22 bg-surface p-14 text-center">
            <InjeraIcon className="mx-auto h-14 w-14" />
            <h1 className="mt-4 text-2xl font-bold">Shop not found</h1>
            <Link
              href="/shop"
              className="mt-6 inline-flex rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink"
            >
              Browse Shop
            </Link>
          </div>
        ) : (
          <>
            <section className="rounded-[2rem] border border-accent/35 bg-surface p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                {shop?.region ?? listings[0]?.region ?? "UK"} Storefront
              </p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
                {storeName}
                {shop?.is_verified && (
                  <span className="ml-2 inline-flex align-middle rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-ink">
                    Verified
                  </span>
                )}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {user && sellerId && user.id !== sellerId && (
                  <button
                    type="button"
                    onClick={() =>
                      void toggleFollowedShop(user.id, sellerId, following).then((r) => {
                        if (!r.ok) showToast(r.error);
                        else {
                          setFollowing(r.followed);
                          showToast(r.followed ? `Following ${storeName}` : "Unfollowed shop");
                        }
                      })
                    }
                    className="rounded-full border border-foreground/20 bg-background px-4 py-1.5 text-xs font-semibold hover:border-accent cursor-pointer"
                  >
                    {following ? "Following ✓" : "+ Follow shop"}
                  </button>
                )}
                <ContactSellerButtons
                  app={shop?.contact_app ?? listings[0]?.contact_app ?? "WhatsApp"}
                  handle={shop?.contact_handle || listings[0]?.contact_handle || ""}
                  message={`Hi ${storeName}! I found your shop on Injera.`}
                />
                {sellerId && (
                  <ReportButton userId={user?.id ?? null} targetType="shop" targetId={sellerId} />
                )}
              </div>
              {shop?.tagline && (
                <p className="mt-2 text-base font-medium text-foreground/80">
                  {shop.tagline}
                </p>
              )}
              {shop?.description && (
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-foreground/72 whitespace-pre-line">
                  {shop.description}
                </p>
              )}

              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                <div className="rounded-2xl border border-foreground/12 bg-background p-3.5">
                  <p className="text-foreground/55">Location</p>
                  <p className="mt-1 font-semibold">
                    {[shop?.city || listings[0]?.city, shop?.neighborhood]
                      .filter(Boolean)
                      .join(" · ") || "Not specified"}
                  </p>
                </div>
                <div className="rounded-2xl border border-foreground/12 bg-background p-3.5">
                  <p className="text-foreground/55">Hours</p>
                  <p className="mt-1 font-semibold">
                    {shop?.opening_hours || "Ask seller"}
                  </p>
                </div>
                <div className="rounded-2xl border border-foreground/12 bg-background p-3.5">
                  <p className="text-foreground/55">Pickup &amp; Delivery</p>
                  <p className="mt-1 font-semibold">
                    {[shop?.pickup_note, shop?.delivery_note]
                      .filter(Boolean)
                      .join(" / ") || "Check each item"}
                  </p>
                </div>
                <div className="rounded-2xl border border-foreground/12 bg-background p-3.5">
                  <p className="text-foreground/55">Contact</p>
                  <p className="mt-1 font-semibold">
                    {shop?.contact_app ?? listings[0]?.contact_app ?? "WhatsApp"}
                    {(shop?.contact_handle || listings[0]?.contact_handle)
                      ? ` · ${shop?.contact_handle || listings[0]?.contact_handle}`
                      : ""}
                  </p>
                </div>
              </div>
            </section>

            <h2 className="mt-8 text-xl font-bold tracking-tight">
              Items from {storeName} ({listings.length})
            </h2>

            {listings.length === 0 ? (
              <div className="mt-4 rounded-3xl border border-dashed border-foreground/20 bg-surface p-12 text-center text-sm text-foreground/70">
                No active items posted by this shop right now.
              </div>
            ) : (
              <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {listings.map((item) => {
                  const inCart =
                    cartItems.find((i) => i.listing_id === item.id)?.quantity ?? 0;
                  const outOfStock = item.stock_qty <= 0;
                  const maxAllowed = Math.min(item.stock_qty, Math.max(1, item.max_per_buyer || 50));
                  const atMax = inCart >= maxAllowed && item.stock_qty > 0;
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col overflow-hidden rounded-3xl border border-foreground/12 bg-surface"
                    >
                      <Link
                        href={`/product?id=${encodeURIComponent(item.id)}`}
                        className="relative aspect-[4/3] overflow-hidden bg-background"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.image_url || getCategoryFallbackImage(item.category)}
                          alt={item.title}
                          className="h-full w-full object-cover transition-transform hover:scale-105"
                        />
                      </Link>
                      <div className="flex flex-1 flex-col p-5">
                        <span className="text-xs font-semibold uppercase tracking-wider text-accent">
                          {getCategoryLabel(item.category)}
                        </span>
                        <Link
                          href={`/product?id=${encodeURIComponent(item.id)}`}
                          className="mt-1 text-lg font-bold tracking-tight hover:text-accent"
                        >
                          {item.title}
                        </Link>
                        <p className="mt-1 text-xs text-foreground/60">
                          {formatFulfillmentLabel(item.fulfillment)} · {item.stock_qty} in stock
                        </p>
                        <div className="mt-4 flex items-center justify-between gap-2 border-t border-foreground/12 pt-4">
                          <p className="text-lg font-bold">
                            {formatListingPrice(item.price, item.region)}
                            <span className="ml-1 text-xs font-normal text-foreground/60">
                              {item.unit}
                            </span>
                          </p>
                          {!isSellerOnly && (
                            <button
                              type="button"
                              disabled={outOfStock || atMax}
                              onClick={() => addItem(item, 1)}
                              className="rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-40 cursor-pointer"
                            >
                              {outOfStock
                                ? "Sold out"
                                : atMax
                                  ? `Max (${inCart})`
                                  : inCart > 0
                                    ? `+ Add (${inCart})`
                                    : "+ Add"}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {!reviewsMissing && (
              <section className="mt-10">
                <h2 className="text-xl font-bold tracking-tight">
                  Reviews ({reviews.length})
                </h2>
                {reviews.length === 0 ? (
                  <p className="mt-3 rounded-3xl border border-dashed border-foreground/20 bg-surface p-8 text-sm text-foreground/65">
                    No reviews yet. Completed orders can leave a review.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {reviews.map((rev) => (
                      <article key={rev.id} className="rounded-3xl border border-foreground/12 bg-surface p-5 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-accent">
                            {"★".repeat(rev.rating)}{"☆".repeat(5 - rev.rating)}
                          </span>
                          <span className="text-xs text-foreground/55">
                            {new Date(rev.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        {rev.comment && <p className="mt-2 text-foreground/85">{rev.comment}</p>}
                        {rev.seller_reply && (
                          <div className="mt-3 rounded-2xl border border-foreground/10 bg-background px-4 py-2.5 text-xs">
                            <p className="font-bold text-accent">Seller reply</p>
                            <p className="mt-0.5 text-foreground/80">{rev.seller_reply}</p>
                          </div>
                        )}
                        {user?.id === rev.seller_id && !rev.seller_reply && (
                          replyingId === rev.id ? (
                            <div className="mt-3 flex gap-2">
                              <input
                                type="text"
                                value={replyDraft}
                                onChange={(e) => setReplyDraft(e.target.value)}
                                placeholder="Write a public reply..."
                                className="flex-1 rounded-full border border-foreground/20 bg-background px-4 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void replyToReview(rev.id, replyDraft).then((r) => {
                                    if (!r.ok) showToast(r.error);
                                    else {
                                      setReviews((prev) =>
                                        prev.map((x) => (x.id === rev.id ? r.review : x))
                                      );
                                      setReplyingId(null);
                                      setReplyDraft("");
                                    }
                                  })
                                }
                                className="rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink cursor-pointer"
                              >
                                Post
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingId(rev.id);
                                setReplyDraft("");
                              }}
                              className="mt-3 text-xs font-semibold text-accent underline underline-offset-4 cursor-pointer"
                            >
                              Reply to review
                            </button>
                          )
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
