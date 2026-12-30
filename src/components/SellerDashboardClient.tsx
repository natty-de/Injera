"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { RoleGate } from "@/components/RoleGate";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import { fetchMyListings, formatListingPrice, type ListingRecord } from "@/lib/listings";
import { fetchSellerOrders, type OrderRecord } from "@/lib/orders";
import { fetchMyShop, type ShopRecord } from "@/lib/shops";

export function SellerDashboardClient() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [listings, setListings] = useState<ListingRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [shop, setShop] = useState<ShopRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [nowMs, setNowMs] = useState(0);

  const loadData = useCallback(async (sellerId: string) => {
    setLoading(true);
    setError("");
    const [lRes, oRes, sRow] = await Promise.all([
      fetchMyListings(sellerId),
      fetchSellerOrders(sellerId),
      fetchMyShop(sellerId),
    ]);
    if (lRes.ok) setListings(lRes.listings);
    else setError(lRes.error);
    if (oRes.ok) setOrders(oRes.orders);
    else setError((p) => p || oRes.error);
    setShop(sRow);
    setNowMs(Date.now());
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u && (u.role === "seller" || u.role === "admin")) void loadData(u.id);
    });
    const unsub = subscribeToAuthChanges((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u && (u.role === "seller" || u.role === "admin")) void loadData(u.id);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadData]);

  const metrics = useMemo(() => {
    const weekAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
    const monthAgo = nowMs - 30 * 24 * 60 * 60 * 1000;
    let needsAction = 0;
    let weekGBP = 0;
    let weekKRW = 0;
    let monthGBP = 0;
    let monthKRW = 0;
    const itemCounts = new Map<string, { title: string; qty: number }>();

    for (const o of orders) {
      if (o.status === "pending" || o.status === "confirmed" || o.status === "ready") {
        needsAction += 1;
      }
      if (o.status === "cancelled") continue;
      const t = new Date(o.created_at).getTime();
      if (t >= weekAgo) {
        if (o.region === "UK") weekGBP += o.total;
        else weekKRW += o.total;
      }
      if (t >= monthAgo) {
        if (o.region === "UK") monthGBP += o.total;
        else monthKRW += o.total;
      }
      for (const line of o.items) {
        const key = line.listing_id || line.title;
        const cur = itemCounts.get(key) ?? { title: line.title, qty: 0 };
        cur.qty += line.quantity;
        itemCounts.set(key, cur);
      }
    }

    const topItems = Array.from(itemCounts.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
    const lowStock = listings.filter((l) => l.status === "active" && l.stock_qty <= 3);

    return { needsAction, weekGBP, weekKRW, monthGBP, monthKRW, topItems, lowStock };
  }, [orders, listings, nowMs]);

  const checklist = [
    { label: "Set your shop name", done: Boolean(shop?.shop_name?.trim()) },
    { label: "Add a contact handle", done: Boolean(shop?.contact_handle?.trim()) },
    { label: "Add your first item", done: listings.length > 0 },
    { label: "Publish an active item", done: listings.some((l) => l.status === "active") },
  ];

  if (!authReady || !user || (user.role !== "seller" && user.role !== "admin")) {
    return (
      <RoleGate
        authReady={authReady}
        user={user}
        allowed={["seller", "admin"]}
        title="Sign in to view Seller Dashboard"
        message="Track sales, orders needing action, low stock, and top items."
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              Seller Dashboard
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">
              {shop?.shop_name || user.name}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <Link href="/seller" className="rounded-full bg-accent px-4 py-2 text-accent-ink">
              My Shop
            </Link>
            <Link href="/seller/orders" className="rounded-full border border-foreground/20 bg-surface px-4 py-2 hover:border-accent">
              Orders ({metrics.needsAction})
            </Link>
            <Link href="/seller/offers" className="rounded-full border border-foreground/20 bg-surface px-4 py-2 hover:border-accent">
              My Offers
            </Link>
          </div>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadData(user.id)}
              className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Onboarding checklist */}
        {!checklist.every((c) => c.done) && (
          <section className="rounded-3xl border border-accent/35 bg-surface p-6">
            <h2 className="text-base font-bold">Shop setup checklist</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              {checklist.map((step) => (
                <li
                  key={step.label}
                  className={`rounded-2xl border px-3.5 py-2.5 font-semibold ${
                    step.done
                      ? "border-accent bg-accent/15 text-foreground"
                      : "border-foreground/15 bg-background text-foreground/65"
                  }`}
                >
                  {step.done ? "✓ " : "○ "}
                  {step.label}
                </li>
              ))}
            </ul>
          </section>
        )}

        {loading ? (
          <div className="h-48 animate-pulse rounded-3xl bg-surface" />
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-3xl border border-foreground/12 bg-surface p-5">
                <p className="text-xs text-foreground/60">Orders needing action</p>
                <p className="mt-1 text-3xl font-bold text-accent">{metrics.needsAction}</p>
              </div>
              <div className="rounded-3xl border border-foreground/12 bg-surface p-5">
                <p className="text-xs text-foreground/60">Low stock items (≤ 3)</p>
                <p className="mt-1 text-3xl font-bold">{metrics.lowStock.length}</p>
              </div>
              <div className="rounded-3xl border border-foreground/12 bg-surface p-5">
                <p className="text-xs text-foreground/60">Sales (last 7 days)</p>
                <p className="mt-1 text-xl font-bold">{formatListingPrice(metrics.weekGBP, "UK")}</p>
                <p className="text-sm font-semibold text-foreground/70">{formatListingPrice(metrics.weekKRW, "KR")}</p>
              </div>
              <div className="rounded-3xl border border-foreground/12 bg-surface p-5">
                <p className="text-xs text-foreground/60">Sales (last 30 days)</p>
                <p className="mt-1 text-xl font-bold">{formatListingPrice(metrics.monthGBP, "UK")}</p>
                <p className="text-sm font-semibold text-foreground/70">{formatListingPrice(metrics.monthKRW, "KR")}</p>
              </div>
            </section>

            <section className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-3xl border border-foreground/12 bg-surface p-6">
                <h2 className="text-lg font-bold">Top selling items</h2>
                {metrics.topItems.length === 0 ? (
                  <p className="mt-3 text-sm text-foreground/65">No sales yet.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-foreground/10 text-sm">
                    {metrics.topItems.map((it) => (
                      <li key={it.title} className="flex justify-between py-2.5">
                        <span className="font-semibold">{it.title}</span>
                        <span className="font-mono font-bold text-accent">{it.qty} sold</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-3xl border border-foreground/12 bg-surface p-6">
                <h2 className="text-lg font-bold">Low stock alerts</h2>
                {metrics.lowStock.length === 0 ? (
                  <p className="mt-3 text-sm text-foreground/65">All active items are well stocked.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-foreground/10 text-sm">
                    {metrics.lowStock.map((it) => (
                      <li key={it.id} className="flex justify-between py-2.5">
                        <span className="font-semibold">{it.title}</span>
                        <span className="font-mono font-bold text-accent">{it.stock_qty} left</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
