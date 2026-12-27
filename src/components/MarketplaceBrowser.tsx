"use client";

import { useState } from "react";
import {
  CATEGORIES,
  CATEGORY_MAP,
  formatPrice,
  REGION_LIST,
  REGIONS,
  type CategorySlug,
  type Listing,
  type RegionCode,
} from "@/data/listings";

type RegionFilter = "ALL" | RegionCode;
type CategoryFilter = "ALL" | CategorySlug;

interface MarketplaceBrowserProps {
  listings: Listing[];
}

export function MarketplaceBrowser({ listings }: MarketplaceBrowserProps) {
  const [selectedRegion, setSelectedRegion] = useState<RegionFilter>("ALL");
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("ALL");

  const regionListings =
    selectedRegion === "ALL"
      ? listings
      : listings.filter((item) => item.region === selectedRegion);

  const visibleListings =
    selectedCategory === "ALL"
      ? regionListings
      : regionListings.filter((item) => item.category === selectedCategory);

  const hasFilters = selectedRegion !== "ALL" || selectedCategory !== "ALL";

  const categoryCounts = CATEGORIES.reduce<Record<CategorySlug, number>>(
    (acc, cat) => {
      acc[cat.slug] = regionListings.filter(
        (item) => item.category === cat.slug
      ).length;
      return acc;
    },
    {
      "food-spices": 0,
      "traditional-goods": 0,
      mix: 0,
    }
  );

  function resetFilters() {
    setSelectedRegion("ALL");
    setSelectedCategory("ALL");
  }

  return (
    <section aria-label="Browse marketplace listings" className="mt-10">
      {/* Region switcher */}
      <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted">
              Choose Region
            </p>
            <div
              role="group"
              aria-label="Filter by region"
              className="mt-2.5 flex flex-wrap gap-2"
            >
              <button
                type="button"
                onClick={() => setSelectedRegion("ALL")}
                aria-pressed={selectedRegion === "ALL"}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                  selectedRegion === "ALL"
                    ? "bg-foreground text-surface"
                    : "border border-border bg-background text-foreground hover:border-foreground/30"
                }`}
              >
                All Regions
                <span className="ml-1.5 text-xs opacity-75">
                  {listings.length}
                </span>
              </button>

              {REGION_LIST.map((region) => {
                const count = listings.filter(
                  (item) => item.region === region.code
                ).length;
                const active = selectedRegion === region.code;
                return (
                  <button
                    key={region.code}
                    type="button"
                    onClick={() => setSelectedRegion(region.code)}
                    aria-pressed={active}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-accent text-white"
                        : "border border-border bg-background text-foreground hover:border-accent/40"
                    }`}
                  >
                    {region.shortName} ({region.currencySymbol})
                    <span className="ml-1.5 text-xs opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-xs text-muted md:text-right">
            {selectedRegion === "ALL"
              ? "Showing GBP (£) & KRW (₩) sample listings"
              : `${REGIONS[selectedRegion].name} · ${REGIONS[selectedRegion].hubs}`}
          </p>
        </div>

        {/* Category pills */}
        <div className="mt-5 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Filter by category"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                onClick={() => setSelectedCategory("ALL")}
                aria-pressed={selectedCategory === "ALL"}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                  selectedCategory === "ALL"
                    ? "bg-foreground/10 text-foreground"
                    : "text-muted hover:bg-background hover:text-foreground"
                }`}
              >
                All Categories ({regionListings.length})
              </button>

              {CATEGORIES.map((category) => {
                const active = selectedCategory === category.slug;
                return (
                  <button
                    key={category.slug}
                    type="button"
                    onClick={() => setSelectedCategory(category.slug)}
                    aria-pressed={active}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? `${category.accentBg} ${category.accentText}`
                        : "text-muted hover:bg-background hover:text-foreground"
                    }`}
                  >
                    {category.label} ({categoryCounts[category.slug]})
                  </button>
                );
              })}
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-accent hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results header */}
      <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-muted">
          Showing{" "}
          <span className="font-semibold text-foreground">
            {visibleListings.length}
          </span>{" "}
          of {listings.length} sample{" "}
          {visibleListings.length === 1 ? "listing" : "listings"}
        </p>
        <p className="text-xs text-muted">
          Placeholder data · Real seller posting comes later
        </p>
      </div>

      {/* Listings grid */}
      {visibleListings.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-12 text-center">
          <p className="text-sm font-medium text-foreground">
            No sample listings match these filters yet.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-3 rounded-full bg-accent px-4 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
          >
            Show all listings
          </button>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleListings.map((item) => {
            const category = CATEGORY_MAP[item.category];
            const region = REGIONS[item.region];

            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface transition-shadow hover:shadow-sm"
              >
                <div
                  className={`flex items-center justify-between px-4 py-3 ${category.accentBg}`}
                >
                  <span
                    className={`text-xs font-semibold ${category.accentText}`}
                  >
                    {category.label}
                  </span>
                  <span className="rounded-full bg-surface/80 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                    {region.code}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold leading-snug tracking-tight">
                      {item.title}
                    </h2>
                    {item.badge && (
                      <span className="shrink-0 rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted">
                        {item.badge}
                      </span>
                    )}
                  </div>

                  <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">
                    {item.description}
                  </p>

                  <div className="mt-4 border-t border-border pt-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-lg font-semibold tracking-tight text-foreground">
                        {formatPrice(item.price, item.region)}
                      </span>
                      <span className="text-xs text-muted">{item.unit}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted">
                      <span className="truncate">{item.sellerName}</span>
                      <span className="shrink-0">{item.city}</span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
