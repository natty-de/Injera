"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { InjeraIcon } from "@/components/InjeraLogo";
import { assetPath } from "@/lib/asset";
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

type Region = "ALL" | ListingRegion;
type Category = "ALL" | ListingCategory;

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Create a free account",
    body: "Sign up with Google or a verified email as a Buyer or Seller in seconds.",
  },
  {
    step: "02",
    title: "List or browse locally",
    body: "Sellers post fresh batches, spices, or crafts priced in £ GBP or ₩ KRW.",
  },
  {
    step: "03",
    title: "Pickup or delivery",
    body: "Agree on a safe neighborhood pickup or quick nationwide parcel delivery.",
  },
];

const LAUNCH_REGIONS = [
  {
    code: "UK",
    name: "United Kingdom",
    currency: "GBP (£)",
    hubs: "London · Manchester · Birmingham · Leeds",
    note: "Weekend pickup across community hubs or Royal Mail / courier delivery nationwide.",
  },
  {
    code: "KR",
    name: "South Korea",
    currency: "KRW (₩)",
    hubs: "Seoul · Itaewon · Suwon · Ansan · Busan",
    note: "Easy station pickup near Itaewon or fast 1–2 day parcel shipping across Korea.",
  },
];

const TRUST_HIGHLIGHTS = [
  {
    title: "Verified email & Google login",
    body: "Every account on Injera is real and backed by verified authentication.",
  },
  {
    title: "Admin-reviewed community",
    body: "Invite-only admins keep listings honest and help protect buyers and sellers.",
  },
  {
    title: "Clear local pricing",
    body: "No confusing currency conversions — see prices in £ or ₩ for your country.",
  },
];

export function StandardHome() {
  const { t } = useI18n();
  const [listings, setListings] = useState<ListingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [region, setRegion] = useState<Region>("ALL");
  const [category, setCategory] = useState<Category>("ALL");
  const [query, setQuery] = useState("");

  const loadListings = async () => {
    setLoading(true);
    setLoadError("");
    const res = await fetchActiveListings();
    if (!res.ok) {
      setLoadError(res.error);
      setLoading(false);
      return;
    }
    setListings(res.listings);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    void fetchActiveListings().then((res) => {
      if (!active) return;
      if (!res.ok) setLoadError(res.error);
      else setListings(res.listings);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listings.filter((item) => {
      if (region !== "ALL" && item.region !== region) return false;
      if (category !== "ALL" && item.category !== category) return false;
      if (q) {
        const text = `${item.title} ${item.description} ${item.city} ${item.neighborhood} ${item.seller_name} ${item.schedule}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [listings, region, category, query]);

  const activeCategoryLabel =
    category === "ALL"
      ? null
      : CATEGORY_OPTIONS.find((c) => c.slug === category)?.label ?? null;

  const hasFilters = region !== "ALL" || category !== "ALL" || query.trim().length > 0;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />

      {/* Seasonal holiday collections & weekly injera pre-orders */}
      <div className="border-b border-foreground/10 bg-surface/65">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold uppercase tracking-wider text-accent">
              {t("home.collections")}
            </span>
            {[
              { slug: "enkutatash", label: "Enkutatash" },
              { slug: "genna", label: "Genna" },
              { slug: "timkat", label: "Timkat" },
              { slug: "fasika", label: "Fasika" },
            ].map((h) => (
              <Link
                key={h.slug}
                href={`/shop?collection=${h.slug}`}
                className="rounded-full border border-foreground/15 bg-background px-2.5 py-0.5 font-medium hover:border-accent"
              >
                {h.label}
              </Link>
            ))}
          </div>
          <Link
            href="/preorders"
            className="font-semibold text-accent underline underline-offset-4 hover:opacity-80"
          >
            {t("home.weeklyPreorders")}
          </Link>
        </div>
      </div>

      <main id="top" className="flex-1">
        {/* Full-bleed Photographic Hero */}
        <section className="relative overflow-hidden">
          <div className="relative mx-auto max-w-7xl px-4 pt-5 sm:px-6 sm:pt-7">
            <div className="relative min-h-[460px] overflow-hidden rounded-[2rem] border border-foreground/12 shadow-xl sm:min-h-[520px] lg:min-h-[560px]">
              <Image
                src={assetPath("/images/hero-injera.jpg")}
                alt="Freshly baked Ethiopian teff injera with berbere spice, shiro stew, coffee beans, and a clay jebena"
                fill
                priority
                sizes="(max-width: 1280px) 100vw, 1280px"
                className="object-cover object-[70%_center]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#14100E]/92 via-[#14100E]/72 to-[#14100E]/18"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#14100E]/65 via-transparent to-transparent"
              />

              <div className="relative z-10 flex min-h-[460px] flex-col justify-between p-7 sm:min-h-[520px] sm:p-12 lg:min-h-[560px] lg:p-14">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#F5EFE6]/16 px-3.5 py-1 text-xs font-semibold tracking-wide text-[#F5EFE6] backdrop-blur-md">
                    United Kingdom · £ GBP
                  </span>
                  <span className="rounded-full bg-[#F5EFE6]/16 px-3.5 py-1 text-xs font-semibold tracking-wide text-[#F5EFE6] backdrop-blur-md">
                    South Korea · ₩ KRW
                  </span>
                </div>

                <div className="max-w-2xl py-8">
                  <h1 className="text-4xl font-bold leading-[1.06] tracking-tight text-[#F5EFE6] sm:text-5xl lg:text-6xl">
                    Taste &amp; craft from home, close to you.
                  </h1>
                  <p className="mt-4 max-w-xl text-base leading-relaxed text-[#F5EFE6]/85 sm:text-lg">
                    A warm community marketplace connecting Ethiopians abroad with
                    fresh injera, authentic spices, and traditional goods.
                  </p>

                  {/* Search + Region pill bar */}
                  <div className="mt-7 flex flex-col gap-2 rounded-3xl bg-[#FBF8F3] p-2 text-[#231914] shadow-2xl sm:flex-row sm:items-center sm:rounded-full">
                    <div className="flex flex-1 items-center gap-2.5 px-3 py-1.5">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-5 w-5 shrink-0 text-[#231914]/55"
                        aria-hidden="true"
                      >
                        <circle cx="11" cy="11" r="8" />
                        <path d="m21 21-4.3-4.3" />
                      </svg>
                      <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search injera, berbere, jebena, London, Seoul..."
                        aria-label="Search marketplace listings"
                        className="w-full bg-transparent text-sm font-medium text-[#231914] placeholder:text-[#231914]/50 focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-1.5 sm:justify-end">
                      <div className="inline-flex rounded-full bg-[#231914]/8 p-1 text-xs font-semibold">
                        {(
                          [
                            { code: "ALL", label: "All" },
                            { code: "UK", label: "UK" },
                            { code: "KR", label: "KR" },
                          ] as const
                        ).map((r) => (
                          <button
                            key={r.code}
                            type="button"
                            onClick={() => setRegion(r.code)}
                            aria-pressed={region === r.code}
                            className={`rounded-full px-3 py-1.5 transition-colors cursor-pointer ${
                              region === r.code
                                ? "bg-[#231914] text-[#FBF8F3]"
                                : "text-[#231914]/70 hover:text-[#231914]"
                            }`}
                          >
                            {r.label}
                          </button>
                        ))}
                      </div>
                      <a
                        href="#listings"
                        className="inline-flex shrink-0 items-center rounded-full bg-accent px-5 py-2.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
                      >
                        Explore
                      </a>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#F5EFE6]/80">
                  <span>
                    {listings.length === 0
                      ? "Opening soon for sellers"
                      : `${listings.length} live ${listings.length === 1 ? "listing" : "listings"}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Local pickup &amp; nationwide parcel</span>
                  <span aria-hidden="true">·</span>
                  <span>Built for the diaspora</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Photographic Category Showcase */}
        <section id="categories" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                Browse
              </p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
                Categories on Injera
              </h2>
            </div>
            {category !== "ALL" && (
              <button
                type="button"
                onClick={() => setCategory("ALL")}
                className="text-sm font-semibold text-foreground/75 underline underline-offset-4 hover:text-foreground cursor-pointer"
              >
                Show all categories
              </button>
            )}
          </div>

          <div className="mt-7 grid gap-5 md:grid-cols-3">
            {CATEGORY_OPTIONS.map((cat) => {
              const active = category === cat.slug;
              const count = listings.filter(
                (i) =>
                  i.category === cat.slug &&
                  (region === "ALL" || i.region === region)
              ).length;

              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => {
                    setCategory(active ? "ALL" : cat.slug);
                    document
                      .getElementById("listings")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  aria-pressed={active}
                  className={`group relative aspect-[4/3] overflow-hidden rounded-3xl text-left transition-all duration-300 cursor-pointer ${
                    active
                      ? "ring-4 ring-accent ring-offset-2 ring-offset-background"
                      : "border border-foreground/12"
                  }`}
                >
                  <Image
                    src={assetPath(cat.fallbackImage)}
                    alt={cat.label}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#14100E]/88 via-[#14100E]/25 to-transparent"
                  />

                  <span className="absolute right-4 top-4 rounded-full bg-[#F5EFE6]/18 px-3 py-1 text-xs font-semibold text-[#F5EFE6] backdrop-blur-md">
                    {count === 0 ? "0 items yet" : `${count} ${count === 1 ? "item" : "items"}`}
                  </span>

                  <div className="absolute inset-x-0 bottom-0 p-6">
                    <h3 className="text-xl font-bold tracking-tight text-[#F5EFE6]">
                      {cat.label}
                    </h3>
                    <p className="mt-1 text-sm text-[#F5EFE6]/82">{cat.note}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Live Listings Feed (real Supabase data, Day-0 empty state when 0 items) */}
        <section id="listings" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                Live shop feed
              </p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
                {activeCategoryLabel ? activeCategoryLabel : "Community listings"}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-full border border-foreground/15 bg-surface p-1 text-xs font-semibold">
                {(
                  [
                    { code: "ALL", label: "All Regions" },
                    { code: "UK", label: "UK (£)" },
                    { code: "KR", label: "Korea (₩)" },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => setRegion(r.code)}
                    aria-pressed={region === r.code}
                    className={`rounded-full px-3.5 py-1.5 transition-colors cursor-pointer ${
                      region === r.code
                        ? "bg-foreground text-background"
                        : "text-foreground/70 hover:text-foreground"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setRegion("ALL");
                    setCategory("ALL");
                    setQuery("");
                  }}
                  className="text-xs font-semibold text-foreground/75 underline underline-offset-4 hover:text-foreground cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {!loading && filtered.length > 0 ? (
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((item) => (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-foreground/12 bg-surface transition-all duration-300 hover:-translate-y-1 hover:border-accent/50 hover:shadow-xl"
                >
                  <Link
                    href={`/product?id=${encodeURIComponent(item.id)}`}
                    className="relative block aspect-[4/3] overflow-hidden bg-background"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.image_url || getCategoryFallbackImage(item.category)}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#14100E]/45 via-transparent to-transparent"
                    />
                    <span className="absolute left-4 top-4 rounded-full bg-[#FBF8F3]/92 px-3 py-1 font-mono text-[11px] font-bold text-[#231914] shadow-sm">
                      {item.region} · {item.city}
                      {item.neighborhood ? ` · ${item.neighborhood}` : ""}
                    </span>
                    <span className="absolute bottom-4 left-4 rounded-full bg-[#14100E]/75 px-3 py-1 text-[11px] font-medium text-[#F5EFE6] backdrop-blur-xs">
                      {item.schedule || formatFulfillmentLabel(item.fulfillment)}
                    </span>
                  </Link>

                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-xs font-semibold uppercase tracking-[0.1em] text-accent">
                      {getCategoryLabel(item.category)}
                    </p>
                    <Link
                      href={`/product?id=${encodeURIComponent(item.id)}`}
                      className="mt-1.5 text-lg font-bold tracking-tight hover:text-accent"
                    >
                      {item.title}
                    </Link>
                    {item.description && (
                      <p className="mt-2 flex-1 text-sm leading-relaxed text-foreground/72 line-clamp-2">
                        {item.description}
                      </p>
                    )}

                    <div className="mt-5 flex items-end justify-between border-t border-foreground/12 pt-4">
                      <div>
                        <p className="text-xl font-bold tracking-tight leading-none">
                          {formatListingPrice(item.price, item.region)}
                        </p>
                        <p className="mt-1 text-xs text-foreground/60">{item.unit}</p>
                      </div>
                      <div className="text-right">
                        <Link
                          href={`/store?id=${encodeURIComponent(item.seller_id)}`}
                          className="text-xs font-semibold text-foreground/80 underline-offset-2 hover:text-accent hover:underline"
                        >
                          {item.seller_name || "Community Seller"}
                        </Link>
                        <p className="text-[11px] text-foreground/55">
                          {item.contact_app}
                          {item.contact_handle ? ` · ${item.contact_handle}` : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : loadError ? (
            <div className="mt-6 rounded-[2rem] border border-accent/40 bg-accent/10 px-6 py-12 text-center">
              <h3 className="text-xl font-bold tracking-tight">Couldn&apos;t load live listings</h3>
              <p className="mx-auto mt-2 max-w-lg text-sm text-foreground/72">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadListings()}
                className="mt-5 rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="mt-6 rounded-[2rem] border border-dashed border-foreground/22 bg-surface px-6 py-14 text-center sm:px-12 sm:py-16">
              <div className="mx-auto inline-flex items-center justify-center">
                <InjeraIcon className="h-14 w-14" />
              </div>
              <h3 className="mt-5 text-2xl font-bold tracking-tight">
                {loading
                  ? "Checking live listings..."
                  : listings.length > 0
                    ? "No items match your filter"
                    : "No items posted yet"}
              </h3>
              <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-foreground/72 sm:text-base">
                {listings.length > 0
                  ? "Try clearing your search or switching region/category."
                  : `We're keeping Injera 100% real — no fake posts. As soon as sellers in ${
                      region === "UK"
                        ? "the United Kingdom"
                        : region === "KR"
                          ? "South Korea"
                          : "the UK and South Korea"
                    } publish${
                      activeCategoryLabel ? ` ${activeCategoryLabel.toLowerCase()}` : " their first items"
                    }, they will appear right here.`}
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/seller"
                  className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
                >
                  Open Seller Studio
                </Link>
                <a
                  href="#how-it-works"
                  className="rounded-full border border-foreground/22 bg-background px-6 py-3 text-sm font-semibold transition-colors hover:border-accent"
                >
                  See how it works
                </a>
              </div>
            </div>
          )}
        </section>

        {/* How Injera Works */}
        <section id="how-it-works" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
            Simple by design
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
            How Injera works
          </h2>

          <div className="mt-7 grid gap-5 md:grid-cols-3">
            {HOW_IT_WORKS.map((item) => (
              <div
                key={item.step}
                className="rounded-3xl border border-foreground/12 bg-surface p-6 sm:p-7"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-accent/18 font-mono text-xs font-bold text-accent">
                  {item.step}
                </span>
                <h3 className="mt-4 text-lg font-bold tracking-tight">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-foreground/72">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Launch Regions */}
        <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
            Starting local
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
            Launching first in two communities
          </h2>

          <div className="mt-7 grid gap-5 md:grid-cols-2">
            {LAUNCH_REGIONS.map((loc) => (
              <article
                key={loc.code}
                className="rounded-3xl border border-foreground/12 bg-surface p-7"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xl font-bold tracking-tight">{loc.name}</h3>
                  <span className="rounded-full bg-accent px-3 py-1 font-mono text-xs font-bold text-accent-ink">
                    {loc.currency}
                  </span>
                </div>
                <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-foreground/60">
                  {loc.hubs}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-foreground/75">
                  {loc.note}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Trust strip */}
        <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20">
          <div className="grid gap-5 rounded-[2rem] border border-foreground/12 bg-surface p-6 sm:p-8 md:grid-cols-3">
            {TRUST_HIGHLIGHTS.map((point) => (
              <div key={point.title} className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
                  <h3 className="text-sm font-bold tracking-tight">{point.title}</h3>
                </div>
                <p className="pl-4.5 text-sm leading-relaxed text-foreground/70">
                  {point.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Split-panel editorial community CTA */}
        <section id="sell" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-22">
          <div className="grid overflow-hidden rounded-[2rem] border border-foreground/12 bg-surface lg:grid-cols-2">
            <div className="relative min-h-[280px] lg:min-h-[380px]">
              <Image
                src={assetPath("/images/cat-mix.jpg")}
                alt="Curated Ethiopian coffee, spice jar, roasted kolo, and woven scarf gift box"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>

            <div className="flex flex-col justify-center p-8 sm:p-12 lg:p-14">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                For local sellers
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                Be one of the first shops on Injera.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-foreground/75">
                Baking fresh Friday injera in London or packing homemade shiro in
                Seoul? Open Seller Studio and publish your first item in under a minute.
              </p>

              <ul className="mt-6 space-y-2.5 text-sm font-medium">
                {[
                  "Local prices in GBP (£) and KRW (₩)",
                  "Real photo upload straight from your phone",
                  "Clear pickup or nationwide courier options",
                ].map((line) => (
                  <li key={line} className="flex items-center gap-2.5">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/seller"
                  className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
                >
                  Open Seller Studio
                </Link>
                <Link
                  href="/"
                  className="rounded-full border border-foreground/22 px-6 py-3 text-sm font-semibold transition-colors hover:border-accent"
                >
                  Replay intro
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Editorial Footer */}
      <footer className="border-t border-foreground/12 bg-surface/60">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-2.5">
            <InjeraIcon className="h-7 w-7" />
            <div>
              <p className="text-base font-semibold tracking-tight leading-tight">Injera</p>
              <p className="text-xs text-foreground/65">
                Ethiopian diaspora marketplace · UK &amp; South Korea
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-foreground/70">
            <a href="#top" className="hover:text-foreground">
              Home
            </a>
            <Link href="/seller" className="hover:text-foreground">
              Seller Studio
            </Link>
            <Link href="/login" className="hover:text-foreground">
              Sign in
            </Link>
            <Link href="/" className="hover:text-foreground">
              Intro
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
