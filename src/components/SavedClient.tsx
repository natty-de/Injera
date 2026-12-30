"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { RoleGate } from "@/components/RoleGate";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import { fetchActiveListings, formatListingPrice, getCategoryFallbackImage, type ListingRecord } from "@/lib/listings";
import { fetchFollowedShopIds, fetchSavedItemIds, toggleFollowedShop, toggleSavedItem } from "@/lib/phase4";
import { fetchAllShops, type ShopRecord } from "@/lib/shops";

export function SavedClient() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [savedItems, setSavedItems] = useState<ListingRecord[]>([]);
  const [followedShops, setFollowedShops] = useState<ShopRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadSaved = useCallback(async (userId: string) => {
    setLoading(true);
    setError("");
    const [savedRes, followRes, listingsRes, shopsRes] = await Promise.all([
      fetchSavedItemIds(userId),
      fetchFollowedShopIds(userId),
      fetchActiveListings(),
      fetchAllShops(),
    ]);

    if (!savedRes.ok) {
      setError(savedRes.error);
      setLoading(false);
      return;
    }
    if (!followRes.ok) {
      setError(followRes.error);
      setLoading(false);
      return;
    }

    const savedSet = new Set(savedRes.ids);
    const followSet = new Set(followRes.ids);
    setSavedItems(
      listingsRes.ok ? listingsRes.listings.filter((l) => savedSet.has(l.id)) : []
    );
    setFollowedShops(
      shopsRes.ok ? shopsRes.shops.filter((s) => followSet.has(s.owner_id)) : []
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u && (u.role === "buyer" || u.role === "admin")) void loadSaved(u.id);
    });
    const unsub = subscribeToAuthChanges((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u && (u.role === "buyer" || u.role === "admin")) void loadSaved(u.id);
      else {
        setSavedItems([]);
        setFollowedShops([]);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadSaved]);

  if (!authReady || !user || (user.role !== "buyer" && user.role !== "admin")) {
    return (
      <RoleGate
        authReady={authReady}
        user={user}
        allowed={["buyer", "admin"]}
        title="Sign in to view Saved items"
        message="Keep your favorite items and followed shops in one place."
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 space-y-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
            Buyer
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Saved &amp; Following</h1>
        </div>

        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadSaved(user.id)}
              className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="h-48 animate-pulse rounded-3xl bg-surface" />
        ) : (
          <>
            <section>
              <h2 className="text-xl font-bold">Saved items ({savedItems.length})</h2>
              {savedItems.length === 0 ? (
                <p className="mt-3 rounded-3xl border border-dashed border-foreground/20 bg-surface p-8 text-sm text-foreground/65">
                  No saved items yet. Tap Save on any product page.
                </p>
              ) : (
                <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {savedItems.map((item) => (
                    <article
                      key={item.id}
                      className="overflow-hidden rounded-3xl border border-foreground/12 bg-surface"
                    >
                      <Link href={`/product?id=${encodeURIComponent(item.id)}`} className="block aspect-[4/3] bg-background">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.image_url || getCategoryFallbackImage(item.category)}
                          alt={item.title}
                          className="h-full w-full object-cover"
                        />
                      </Link>
                      <div className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <Link href={`/product?id=${encodeURIComponent(item.id)}`} className="block truncate font-bold hover:text-accent">
                            {item.title}
                          </Link>
                          <p className="text-xs font-semibold text-accent">
                            {formatListingPrice(item.price, item.region)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleSavedItem(user.id, item.id, true).then((r) => {
                              if (r.ok) setSavedItems((p) => p.filter((x) => x.id !== item.id));
                            })
                          }
                          className="rounded-full border border-foreground/20 px-3 py-1 text-xs font-semibold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="text-xl font-bold">Followed shops ({followedShops.length})</h2>
              {followedShops.length === 0 ? (
                <p className="mt-3 rounded-3xl border border-dashed border-foreground/20 bg-surface p-8 text-sm text-foreground/65">
                  Not following any shops yet. Tap Follow on any storefront page.
                </p>
              ) : (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {followedShops.map((shop) => (
                    <div
                      key={shop.owner_id}
                      className="flex items-center justify-between gap-3 rounded-3xl border border-foreground/12 bg-surface p-5"
                    >
                      <div>
                        <Link
                          href={`/store?id=${encodeURIComponent(shop.owner_id)}`}
                          className="text-base font-bold hover:text-accent"
                        >
                          {shop.shop_name}
                        </Link>
                        <p className="text-xs text-foreground/65">
                          {shop.region} · {shop.city}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void toggleFollowedShop(user.id, shop.owner_id, true).then((r) => {
                            if (r.ok) setFollowedShops((p) => p.filter((x) => x.owner_id !== shop.owner_id));
                          })
                        }
                        className="rounded-full border border-foreground/20 px-3 py-1 text-xs font-semibold cursor-pointer"
                      >
                        Unfollow
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
