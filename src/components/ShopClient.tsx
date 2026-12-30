"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type DragEvent } from "react";
import { AppHeader } from "@/components/AppHeader";
import { InjeraIcon } from "@/components/InjeraLogo";
import { SideCart } from "@/components/SideCart";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { useI18n } from "@/lib/i18n";
import {
  CATEGORY_OPTIONS,
  fetchActiveListings,
  formatFulfillmentLabel,
  formatListingPrice,
  getCategoryFallbackImage,
  getCategoryLabel,
  type ListingCategory,
  type ListingRecord,
  type ListingRegion,
} from "@/lib/listings";
import { fetchAllShops, type ShopRecord } from "@/lib/shops";
import { HOLIDAY_COLLECTIONS } from "@/lib/phase6";

export function ShopClient() {
  const { items: cartItems, itemCount, addItem } = useCart();
  const { t } = useI18n();

  const [user, setUser] = useState<SessionUser | null>(null);
  const [listings, setListings] = useState<ListingRecord[]>([]);
  const [shops, setShops] = useState<ShopRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const searchParams = useSearchParams();
  const initialCollection = searchParams.get("collection")?.trim() ?? "";

  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<"ALL" | ListingRegion>("ALL");
  const [category, setCategory] = useState<"ALL" | ListingCategory>("ALL");
  const [collectionFilter, setCollectionFilter] = useState<string>(initialCollection);
  const [selectedSellerId, setSelectedSellerId] = useState<string>("ALL");
  const [cityFilter, setCityFilter] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "price-asc" | "price-desc">("newest");

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem("injera-region");
        if (saved === "UK" || saved === "KR" || saved === "ALL") setRegion(saved);
      } catch {
        // Ignore storage errors.
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  function pickRegion(next: "ALL" | ListingRegion) {
    setRegion(next);
    try {
      localStorage.setItem("injera-region", next);
    } catch {
      // Ignore storage errors.
    }
  }

  const isSellerOnly = user?.role === "seller";

  const loadShop = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    const [listingRes, shopRes] = await Promise.all([
      fetchActiveListings(),
      fetchAllShops(),
    ]);
    if (!listingRes.ok) {
      setLoadError(listingRes.error);
      setLoading(false);
      return;
    }
    setListings(listingRes.listings);
    if (shopRes.ok) setShops(shopRes.shops);
    else setLoadError(shopRes.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((sessionUser) => {
      if (active) setUser(sessionUser);
    });
    const unsub = subscribeToAuthChanges((sessionUser) => {
      if (active) setUser(sessionUser);
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadShop(), 0);
    return () => window.clearTimeout(t);
  }, [loadShop]);

  const sellersWithItems = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of listings) {
      map.set(row.seller_id, row.seller_name || "Shop");
    }
    for (const shop of shops) {
      if (!map.has(shop.owner_id)) map.set(shop.owner_id, shop.shop_name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [listings, shops]);

  const activeShop = useMemo(
    () =>
      selectedSellerId === "ALL"
        ? null
        : shops.find((s) => s.owner_id === selectedSellerId) ?? null,
    [selectedSellerId, shops]
  );

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const row of listings) {
      if (row.city.trim()) set.add(row.city.trim());
    }
    return Array.from(set).sort();
  }, [listings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = listings.filter((item) => {
      if (selectedSellerId !== "ALL" && item.seller_id !== selectedSellerId) return false;
      if (region !== "ALL" && item.region !== region) return false;
      if (category !== "ALL" && item.category !== category) return false;
      if (collectionFilter && item.collection_slug !== collectionFilter) return false;
      if (cityFilter && item.city.trim().toLowerCase() !== cityFilter.toLowerCase()) return false;
      if (q) {
        const text = `${item.title} ${item.description} ${item.ingredients} ${item.origin} ${item.city} ${item.seller_name}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
    if (sortBy === "price-asc") return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === "price-desc") return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [listings, selectedSellerId, region, category, collectionFilter, cityFilter, query, sortBy]);

  const qtyInCart = (listingId: string) =>
    cartItems.find((i) => i.listing_id === listingId)?.quantity ?? 0;

  function handleDragStart(e: DragEvent<HTMLElement>, item: ListingRecord) {
    e.dataTransfer.effectAllowed = "copy";
    e.dataTransfer.setData("text/x-injera-listing-id", item.id);
    e.dataTransfer.setData("text/plain", item.id);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {/* Top bar */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              {t("shop.eyebrow")}
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
              {activeShop
                ? activeShop.shop_name
                : selectedSellerId !== "ALL"
                  ? sellersWithItems.find((s) => s.id === selectedSellerId)?.name ?? "Shop"
                  : t("shop.title")}
            </h1>
            <p className="mt-1 text-sm text-foreground/70">
              {isSellerOnly
                ? "Seller view — browse items on the market. Switch to a Buyer account to place orders."
                : "Drag items straight into your cart on the side, or tap + Add to cart."}
            </p>
          </div>

          {!isSellerOnly && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileCartOpen(true)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-foreground/20 bg-surface px-4 py-2.5 text-sm font-semibold lg:hidden cursor-pointer"
              >
                <span>Open Cart ({itemCount})</span>
              </button>
              <Link
                href="/checkout"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-4 w-4" aria-hidden="true">
                  <circle cx="8" cy="21" r="1" />
                  <circle cx="19" cy="21" r="1" />
                  <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
                </svg>
                <span>{t("shop.cartCheckout")} ({itemCount})</span>
              </Link>
            </div>
          )}
        </div>

        {/* Single-seller shop banner */}
        {activeShop && (
          <section className="mt-6 rounded-3xl border border-accent/40 bg-surface p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                {activeShop.tagline && (
                  <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                    {activeShop.tagline}
                  </p>
                )}
                {activeShop.description && (
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-foreground/80">
                    {activeShop.description}
                  </p>
                )}
                <p className="mt-3 text-xs text-foreground/65">
                  {[
                    activeShop.city,
                    activeShop.neighborhood,
                    activeShop.opening_hours && `Hours: ${activeShop.opening_hours}`,
                    `${activeShop.contact_app}${activeShop.contact_handle ? `: ${activeShop.contact_handle}` : ""}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSellerId("ALL")}
                className="rounded-full border border-foreground/20 bg-background px-4 py-1.5 text-xs font-semibold hover:border-accent cursor-pointer"
              >
                View all shops
              </button>
            </div>
          </section>
        )}

        {/* Filter panel */}
        <section className="mt-6 rounded-3xl border border-foreground/12 bg-surface p-4 sm:p-5 space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("shop.searchPlaceholder")}
              className="flex-1 rounded-full border border-foreground/20 bg-background px-4 py-2 text-sm focus:border-accent focus:outline-none"
            />
            <div className="inline-flex rounded-full border border-foreground/15 bg-background p-1 text-xs font-semibold">
              {(["ALL", "UK", "KR"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => pickRegion(r)}
                  className={`rounded-full px-3.5 py-1.5 cursor-pointer ${
                    region === r ? "bg-foreground text-background" : "text-foreground/70"
                  }`}
                >
                  {r === "ALL" ? t("shop.allRegions") : r === "UK" ? "UK (£)" : "Korea (₩)"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategory("ALL")}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer ${
                category === "ALL"
                  ? "bg-accent text-accent-ink"
                  : "border border-foreground/15 bg-background text-foreground/75"
              }`}
            >
              {t("shop.allCategories")}
            </button>
            {CATEGORY_OPTIONS.map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setCategory(cat.slug)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer ${
                  category === cat.slug
                    ? "bg-accent text-accent-ink"
                    : "border border-foreground/15 bg-background text-foreground/75"
                }`}
              >
                {cat.label}
              </button>
            ))}

            {HOLIDAY_COLLECTIONS.map((h) => (
              <button
                key={h.slug}
                type="button"
                onClick={() => setCollectionFilter((prev) => (prev === h.slug ? "" : h.slug))}
                className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                  collectionFilter === h.slug
                    ? "bg-foreground text-background"
                    : "border border-foreground/15 bg-background text-foreground/70 hover:border-accent"
                }`}
              >
                {h.label}
              </button>
            ))}

            {cities.length > 0 && (
              <select
                aria-label="Filter by city"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="rounded-full border border-foreground/20 bg-background px-3.5 py-1 text-xs font-semibold focus:border-accent focus:outline-none cursor-pointer"
              >
                <option value="">{t("shop.allCities")}</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Sort items"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "newest" | "price-asc" | "price-desc")}
              className="rounded-full border border-foreground/20 bg-background px-3.5 py-1 text-xs font-semibold focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="newest">{t("shop.sortNewest")}</option>
              <option value="price-asc">{t("shop.sortPriceAsc")}</option>
              <option value="price-desc">{t("shop.sortPriceDesc")}</option>
            </select>

            {sellersWithItems.length > 0 && (
              <select
                aria-label="Filter by shop"
                value={selectedSellerId}
                onChange={(e) => setSelectedSellerId(e.target.value)}
                className="ml-auto rounded-full border border-foreground/20 bg-background px-3.5 py-1 text-xs font-semibold focus:border-accent focus:outline-none cursor-pointer"
              >
                <option value="ALL">All shops ({sellersWithItems.length})</option>
                {sellersWithItems.map((s) => (
                  <option key={s.id} value={s.id}>
                    Shop: {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </section>

        {/* Main layout: catalog + persistent side cart on desktop (buyers/admins/guests) */}
        <div
          className={`mt-7 grid gap-7 ${
            isSellerOnly ? "" : "lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start"
          }`}
        >
          {/* Product Grid */}
          <div>
            {loading ? (
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="h-72 animate-pulse rounded-3xl bg-surface" />
                <div className="h-72 animate-pulse rounded-3xl bg-surface" />
              </div>
            ) : loadError ? (
              <div className="rounded-[2rem] border border-accent/40 bg-accent/10 px-6 py-12 text-center">
                <h2 className="text-lg font-bold">Couldn&apos;t load the shop</h2>
                <p className="mt-2 text-sm text-foreground/75">{loadError}</p>
                <button
                  type="button"
                  onClick={() => void loadShop()}
                  className="mt-5 rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-[2rem] border border-dashed border-foreground/22 bg-surface px-6 py-16 text-center">
                <div className="mx-auto inline-flex items-center justify-center">
                  <InjeraIcon className="h-14 w-14" />
                </div>
                <h2 className="mt-4 text-xl font-bold">
                  {listings.length === 0 ? t("shop.emptyTitle") : t("shop.noMatch")}
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-foreground/70">
                  {listings.length === 0
                    ? "Looking for something specific? Post it on the Demands board so sellers can make you an offer!"
                    : "Try clearing your search, region, or shop filter."}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Link
                    href="/demands"
                    className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90"
                  >
                    {t("shop.postDemand")}
                  </Link>
                  {listings.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setRegion("ALL");
                        setCategory("ALL");
                        setSelectedSellerId("ALL");
                      }}
                      className="rounded-full border border-foreground/20 bg-background px-5 py-2.5 text-sm font-semibold cursor-pointer"
                    >
                      {t("shop.resetFilters")}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div
                className={`grid gap-6 sm:grid-cols-2 ${
                  isSellerOnly ? "lg:grid-cols-3" : "xl:grid-cols-3"
                }`}
              >
                {filtered.map((item) => {
                  const inCart = qtyInCart(item.id);
                  const outOfStock = item.stock_qty <= 0;
                  const canDrag = !isSellerOnly && !outOfStock;
                  const maxAllowed = Math.min(item.stock_qty, Math.max(1, item.max_per_buyer || 50));
                  const atMax = inCart >= maxAllowed && item.stock_qty > 0;
                  return (
                    <article
                      key={item.id}
                      draggable={canDrag}
                      onDragStart={(e) => canDrag && handleDragStart(e, item)}
                      title={canDrag ? "Drag into your cart on the side" : undefined}
                      className={`flex flex-col overflow-hidden rounded-3xl border border-foreground/12 bg-surface transition-all hover:border-accent/50 hover:shadow-lg ${
                        canDrag ? "cursor-grab active:cursor-grabbing" : ""
                      }`}
                    >
                      <Link
                        href={`/product?id=${encodeURIComponent(item.id)}`}
                        className="relative aspect-[4/3] overflow-hidden bg-background block"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.image_url || getCategoryFallbackImage(item.category)}
                          alt={item.title}
                          className="h-full w-full object-cover transition-transform hover:scale-105"
                        />
                        <span className="absolute left-3.5 top-3.5 rounded-full bg-[#FBF8F3]/92 px-3 py-1 font-mono text-[11px] font-bold text-[#231914]">
                          {item.region} · {item.city}
                        </span>
                        <span
                          className={`absolute right-3.5 top-3.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            outOfStock
                              ? "bg-foreground text-background"
                              : item.stock_qty <= 3
                                ? "bg-accent text-accent-ink"
                                : "bg-[#14100E]/75 text-[#F5EFE6]"
                          }`}
                        >
                          {outOfStock
                            ? "Out of stock"
                            : item.stock_qty <= 3
                              ? `Only ${item.stock_qty} left`
                              : `${item.stock_qty} in stock`}
                        </span>
                      </Link>

                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold uppercase tracking-wider text-accent">
                            {getCategoryLabel(item.category)}
                          </span>
                          <Link
                            href={`/store?id=${encodeURIComponent(item.seller_id)}`}
                            className="truncate font-semibold underline underline-offset-2 hover:text-accent"
                          >
                            {item.seller_name || "Visit shop"}
                          </Link>
                        </div>

                        <Link
                          href={`/product?id=${encodeURIComponent(item.id)}`}
                          className="mt-1.5 text-lg font-bold tracking-tight hover:text-accent"
                        >
                          {item.title}
                        </Link>
                        {item.description && (
                          <p className="mt-1.5 flex-1 text-sm leading-relaxed text-foreground/72 line-clamp-2">
                            {item.description}
                          </p>
                        )}

                        <p className="mt-2 text-xs text-foreground/60">
                          {formatFulfillmentLabel(item.fulfillment)}
                          {item.schedule ? ` · ${item.schedule}` : ""}
                          {item.origin ? ` · ${item.origin}` : ""}
                        </p>

                        <div className="mt-4 flex items-center justify-between gap-3 border-t border-foreground/12 pt-4">
                          <div>
                            <p className="text-xl font-bold leading-none">
                              {formatListingPrice(item.price, item.region)}
                            </p>
                            <p className="mt-1 text-xs text-foreground/60">{item.unit}</p>
                          </div>

                          {!isSellerOnly && (
                            <button
                              type="button"
                              disabled={outOfStock || atMax}
                              onClick={() => addItem(item, 1)}
                              className="rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer"
                            >
                              {outOfStock
                                ? t("shop.soldOut")
                                : atMax
                                  ? `Max (${inCart})`
                                  : inCart > 0
                                    ? `+ Add (${inCart})`
                                    : t("shop.addToCart")}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Desktop persistent side cart */}
          {!isSellerOnly && (
            <div className="hidden lg:block lg:sticky lg:top-24">
              <SideCart listings={listings} />
            </div>
          )}
        </div>
      </main>

      {/* Mobile slide-over cart drawer */}
      {!isSellerOnly && mobileCartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 lg:hidden"
          onClick={() => setMobileCartOpen(false)}
        >
          <div
            className="h-full w-full max-w-sm overflow-y-auto bg-background p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <SideCart
              listings={listings}
              onCloseMobile={() => setMobileCartOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
