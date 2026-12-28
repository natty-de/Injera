"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ListingCard } from "@/components/ListingCard";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { CATEGORIES, REGION_LIST, REGIONS } from "@/lib/data";
import { getRegionDisplay, getText } from "@/lib/i18n";
import { useMarketplace } from "@/lib/store";
import type { CategorySlug, RegionCode, SortOption } from "@/lib/types";

type RegionFilter = "ALL" | RegionCode;
type CategoryFilter = "ALL" | CategorySlug;
type FulfillmentFilter = "ALL" | "pickup" | "delivery";

export function MarketplaceClient() {
  const { allListings, locale } = useMarketplace();
  const t = getText(locale);

  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<RegionFilter>("ALL");
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [fulfillment, setFulfillment] = useState<FulfillmentFilter>("ALL");
  const [city, setCity] = useState<string>("ALL");
  const [sort, setSort] = useState<SortOption>("featured");

  const availableCities = useMemo(() => {
    const source =
      region === "ALL"
        ? [...REGIONS.UK.cities, ...REGIONS.KR.cities]
        : REGIONS[region].cities;
    const fromCustom = allListings
      .filter((l) => (region === "ALL" ? true : l.region === region))
      .map((l) => l.city);
    return Array.from(new Set([...source, ...fromCustom]));
  }, [region, allListings]);

  const regionListings = useMemo(
    () =>
      region === "ALL"
        ? allListings
        : allListings.filter((item) => item.region === region),
    [allListings, region]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategorySlug, number> = {
      "food-spices": 0,
      "traditional-goods": 0,
      mix: 0,
    };
    for (const item of regionListings) {
      counts[item.category] += 1;
    }
    return counts;
  }, [regionListings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();

    const list = regionListings.filter((item) => {
      if (category !== "ALL" && item.category !== category) return false;
      if (fulfillment !== "ALL") {
        if (item.fulfillment !== "both" && item.fulfillment !== fulfillment) {
          return false;
        }
      }
      if (city !== "ALL" && item.city !== city) return false;
      if (q) {
        const haystack = [
          item.title,
          item.description,
          item.city,
          item.neighborhood ?? "",
          item.sellerName,
          item.category,
          item.region === "UK" ? "uk united kingdom london" : "kr south korea seoul",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sort === "newest") return b.createdAt.localeCompare(a.createdAt);
      if (sort === "price-asc") {
        // Normalize KRW roughly for cross-region comparison only when region is ALL.
        const aVal = a.region === "KR" && region === "ALL" ? a.price / 1700 : a.price;
        const bVal = b.region === "KR" && region === "ALL" ? b.price / 1700 : b.price;
        return aVal - bVal;
      }
      if (sort === "price-desc") {
        const aVal = a.region === "KR" && region === "ALL" ? a.price / 1700 : a.price;
        const bVal = b.region === "KR" && region === "ALL" ? b.price / 1700 : b.price;
        return bVal - aVal;
      }
      // featured
      const featDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
      if (featDiff !== 0) return featDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [regionListings, category, fulfillment, city, query, sort, region]);

  const hasFilters =
    region !== "ALL" ||
    category !== "ALL" ||
    fulfillment !== "ALL" ||
    city !== "ALL" ||
    query.trim().length > 0;

  function resetAll() {
    setRegion("ALL");
    setCategory("ALL");
    setFulfillment("ALL");
    setCity("ALL");
    setQuery("");
    setSort("featured");
  }

  function handleRegionSelect(next: RegionFilter) {
    setRegion(next);
    setCity("ALL");
  }

  function jumpToCity(targetRegion: RegionCode, targetCity: string) {
    setRegion(targetRegion);
    setCity(targetCity);
    setCategory("ALL");
    setQuery("");
    document.getElementById("market-grid")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 sm:px-6 sm:pt-12">
        {/* Compact, warm hero + instant search */}
        <section className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
            {t.brandTag} · UK &amp; South Korea
          </p>
          <h1 className="mt-2.5 text-3xl font-bold tracking-tight text-foreground sm:text-5xl sm:leading-[1.08]">
            {t.heroTitle}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted sm:text-lg">
            {t.heroSubtitle}
          </p>

          {/* Search input */}
          <div className="mt-6 flex items-center gap-2 rounded-full border border-border-subtle bg-surface px-4 py-2 transition-colors focus-within:border-accent">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5 shrink-0 text-muted"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted/80 focus:outline-none sm:text-base"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-muted hover:bg-background hover:text-foreground cursor-pointer"
              >
                {t.clearSearch}
              </button>
            )}
          </div>
        </section>

        {/* Simple Filter Bar: Region + Fulfillment + Categories */}
        <section
          id="market-grid"
          aria-label="Marketplace filters"
          className="mt-8 rounded-3xl border border-border-subtle bg-surface p-4 sm:p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            {/* Region switcher */}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                {t.regionLabel}
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t.regionLabel}>
                <button
                  type="button"
                  onClick={() => handleRegionSelect("ALL")}
                  aria-pressed={region === "ALL"}
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                    region === "ALL"
                      ? "bg-foreground text-background"
                      : "border border-border-subtle bg-background text-foreground hover:border-foreground/40"
                  }`}
                >
                  {t.allRegions}
                  <span className="ml-1.5 text-xs opacity-75">{allListings.length}</span>
                </button>
                {REGION_LIST.map((r) => {
                  const active = region === r.code;
                  const count = allListings.filter((i) => i.region === r.code).length;
                  return (
                    <button
                      key={r.code}
                      type="button"
                      onClick={() => handleRegionSelect(r.code)}
                      aria-pressed={active}
                      className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                        active
                          ? "bg-accent text-accent-ink"
                          : "border border-border-subtle bg-background text-foreground hover:border-accent"
                      }`}
                    >
                      {getRegionDisplay(r.code, locale)}
                      <span className="ml-1.5 text-xs opacity-75">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fulfillment toggle */}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                {t.fulfillmentLabel}
              </p>
              <div
                className="mt-2 inline-flex rounded-full border border-border-subtle bg-background p-1"
                role="group"
                aria-label={t.fulfillmentLabel}
              >
                {(
                  [
                    { key: "ALL", label: t.allFulfillment },
                    { key: "pickup", label: t.pickup },
                    { key: "delivery", label: t.delivery },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setFulfillment(opt.key)}
                    aria-pressed={fulfillment === opt.key}
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      fulfillment === opt.key
                        ? "bg-foreground text-background"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Categories + City + Sort */}
          <div className="mt-4 flex flex-col gap-3 border-t border-border-subtle pt-4 md:flex-row md:items-center md:justify-between">
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
              <button
                type="button"
                onClick={() => setCategory("ALL")}
                aria-pressed={category === "ALL"}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                  category === "ALL"
                    ? "bg-accent-soft text-foreground ring-1 ring-accent"
                    : "bg-background text-muted hover:text-foreground"
                }`}
              >
                {t.allCategories} ({regionListings.length})
              </button>
              {CATEGORIES.map((cat) => {
                const active = category === cat.slug;
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => setCategory(cat.slug)}
                    aria-pressed={active}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-accent-soft text-foreground ring-1 ring-accent"
                        : "bg-background text-muted hover:text-foreground"
                    }`}
                  >
                    {locale === "am" ? cat.labelAm : cat.label} ({categoryCounts[cat.slug]})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={t.cityLabel}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="rounded-full border border-border-subtle bg-background px-3 py-1.5 text-xs font-medium text-foreground focus:border-accent focus:outline-none cursor-pointer"
              >
                <option value="ALL">{t.allCities}</option>
                {availableCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label={t.sortLabel}
                value={sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
                className="rounded-full border border-border-subtle bg-background px-3 py-1.5 text-xs font-medium text-foreground focus:border-accent focus:outline-none cursor-pointer"
              >
                <option value="featured">{t.sortFeatured}</option>
                <option value="newest">{t.sortNewest}</option>
                <option value="price-asc">{t.sortPriceAsc}</option>
                <option value="price-desc">{t.sortPriceDesc}</option>
              </select>
            </div>
          </div>
        </section>

        {/* Results bar */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">
            {t.showingResults}{" "}
            <span className="font-semibold text-foreground">{filtered.length}</span>{" "}
            {t.ofTotal} {allListings.length}{" "}
            {filtered.length === 1 ? t.listingWord : t.listingsWord}
            {region !== "ALL" && (
              <span className="ml-2 text-xs">
                · {REGIONS[region].deliveryNote}
              </span>
            )}
          </p>

          {hasFilters && (
            <button
              type="button"
              onClick={resetAll}
              className="text-xs font-semibold text-foreground underline underline-offset-4 hover:opacity-75 cursor-pointer"
            >
              {t.resetFilters}
            </button>
          )}
        </div>

        {/* Listings grid / Empty state */}
        {filtered.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-border-subtle bg-surface/60 px-6 py-16 text-center">
            <h2 className="text-lg font-semibold text-foreground">{t.emptyTitle}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">{t.emptySubtitle}</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={resetAll}
                className="rounded-full border border-border-subtle bg-background px-5 py-2 text-sm font-semibold text-foreground hover:border-foreground/40 cursor-pointer"
              >
                {t.resetFilters}
              </button>
              <Link
                href="/sell"
                className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink hover:opacity-90"
              >
                {t.postFirst}
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        )}

        {/* How it works strip */}
        <section className="mt-16 rounded-3xl border border-border-subtle bg-surface p-6 sm:p-8">
          <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {t.howTitle}
          </h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {[
              { title: t.howStep1Title, body: t.howStep1Body },
              { title: t.howStep2Title, body: t.howStep2Body },
              { title: t.howStep3Title, body: t.howStep3Body },
            ].map((step) => (
              <div
                key={step.title}
                className="rounded-2xl border border-border-subtle bg-background p-5"
              >
                <h3 className="text-base font-semibold text-foreground">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Browse by city */}
        <section className="mt-12">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {t.browseCitiesTitle}
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {REGION_LIST.map((r) => (
              <div
                key={r.code}
                className="rounded-2xl border border-border-subtle bg-surface p-5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-foreground">
                    {locale === "am" ? r.nameAm : r.name}
                  </h3>
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-xs font-semibold text-foreground">
                    {r.currencyCode} ({r.currencySymbol})
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted">{r.deliveryNote}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {r.cities.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => jumpToCity(r.code, c)}
                      className="rounded-full border border-border-subtle bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:bg-accent-soft cursor-pointer"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Simple seller CTA */}
        <section className="mt-12 rounded-3xl border border-border-subtle bg-accent-soft p-6 sm:p-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {t.sellerCardTitle}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">
              {t.sellerCardBody}
            </p>
          </div>
          <Link
            href="/sell"
            className="inline-flex shrink-0 items-center justify-center rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            {t.postFirst} →
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
