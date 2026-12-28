"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { InjeraIcon } from "@/components/InjeraLogo";
import { assetPath } from "@/lib/asset";

type Region = "ALL" | "UK" | "KR";
type Category = "ALL" | "food-spices" | "traditional-goods" | "mix";

interface SampleListing {
  id: string;
  title: string;
  description: string;
  price: number;
  unit: string;
  region: "UK" | "KR";
  city: string;
  category: Exclude<Category, "ALL">;
  seller: string;
  schedule: string;
  image: string;
  imagePosition?: string;
}

const CATEGORIES: {
  slug: Exclude<Category, "ALL">;
  label: string;
  note: string;
  image: string;
}[] = [
  {
    slug: "food-spices",
    label: "Food & Spices",
    note: "Fresh injera, berbere, shiro & coffee",
    image: "/images/cat-food-spices.jpg",
  },
  {
    slug: "traditional-goods",
    label: "Traditional Goods",
    note: "Jebena sets, mesob, netela & kemis",
    image: "/images/cat-traditional.jpg",
  },
  {
    slug: "mix",
    label: "Mix & Gift Boxes",
    note: "Curated bundles, coffee & kolo",
    image: "/images/cat-mix.jpg",
  },
];

const SAMPLE_LISTINGS: SampleListing[] = [
  {
    id: "uk-injera",
    title: "Fresh 100% Teff Injera",
    description:
      "Soft, tangy rolls fermented traditionally for three days and baked fresh every Friday.",
    price: 12,
    unit: "pack of 10",
    region: "UK",
    city: "London · Peckham",
    category: "food-spices",
    seller: "Selam Kitchen",
    schedule: "Baked Fridays",
    image: "/images/hero-injera.jpg",
    imagePosition: "75% 65%",
  },
  {
    id: "uk-traditional-set",
    title: "Clay Jebena & Netela Set",
    description:
      "Seasoned Ethiopian pouring pot paired with a soft cotton netela scarf with gold trim.",
    price: 68,
    unit: "gift set",
    region: "UK",
    city: "Manchester",
    category: "traditional-goods",
    seller: "Abyssinia Home",
    schedule: "UK parcel · 2 days",
    image: "/images/cat-traditional.jpg",
    imagePosition: "center",
  },
  {
    id: "uk-buna-box",
    title: "Coffee Ceremony Starter Box",
    description:
      "Roasted Yirgacheffe beans, sealed berbere jar, crunchy barley kolo, and woven scarf.",
    price: 29,
    unit: "box",
    region: "UK",
    city: "Leeds",
    category: "mix",
    seller: "Buna Collective",
    schedule: "Ships Mon & Thu",
    image: "/images/cat-mix.jpg",
    imagePosition: "center",
  },
  {
    id: "kr-spices",
    title: "Berbere, Mitmita & Shiro Trio",
    description:
      "Small-batch spice jars and golden chickpea shiro packed cleanly for Korean parcel delivery.",
    price: 22000,
    unit: "3-bowl bundle",
    region: "KR",
    city: "Suwon",
    category: "food-spices",
    seller: "Hana Pantry",
    schedule: "Ships Tue & Fri",
    image: "/images/cat-food-spices.jpg",
    imagePosition: "70% 60%",
  },
  {
    id: "kr-mesob",
    title: "Handwoven Mesob & Buna Pair",
    description:
      "Colorful woven serving basket lid and compact clay coffee set suited for apartment dining.",
    price: 65000,
    unit: "each",
    region: "KR",
    city: "Ansan",
    category: "traditional-goods",
    seller: "Addis Crafts KR",
    schedule: "1 left in batch",
    image: "/images/cat-traditional.jpg",
    imagePosition: "85% 35%",
  },
  {
    id: "kr-care-box",
    title: "Habesha Care Package",
    description:
      "A warm welcome box for students and families in Korea — coffee, kolo, spice, and netela.",
    price: 48000,
    unit: "gift box",
    region: "KR",
    city: "Seoul · Itaewon",
    category: "mix",
    seller: "Habesha Table Seoul",
    schedule: "Weekend pickup",
    image: "/images/cat-mix.jpg",
    imagePosition: "35% 45%",
  },
];

function formatPrice(amount: number, region: "UK" | "KR"): string {
  return new Intl.NumberFormat(region === "UK" ? "en-GB" : "ko-KR", {
    style: "currency",
    currency: region === "UK" ? "GBP" : "KRW",
    maximumFractionDigits: region === "KR" ? 0 : 2,
    minimumFractionDigits: 0,
  }).format(amount);
}

export function StandardHome() {
  const [region, setRegion] = useState<Region>("ALL");
  const [category, setCategory] = useState<Category>("ALL");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const visible = SAMPLE_LISTINGS.filter((item) => {
    if (region !== "ALL" && item.region !== region) return false;
    if (category !== "ALL" && item.category !== category) return false;
    if (q) {
      const text = `${item.title} ${item.description} ${item.city} ${item.seller} ${item.schedule}`.toLowerCase();
      if (!text.includes(q)) return false;
    }
    return true;
  });

  const hasFilters = region !== "ALL" || category !== "ALL" || q.length > 0;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Sticky editorial header — leaves right padding for the global Settings icon */}
      <header className="sticky top-0 z-30 border-b border-foreground/12 bg-background/88 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 pl-5 pr-20 sm:pl-8">
          <Link href="/" className="inline-flex shrink-0 items-center gap-2.5">
            <InjeraIcon className="h-8 w-8" />
            <span className="text-xl font-semibold tracking-tight">Injera</span>
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-7 text-sm font-medium md:flex"
          >
            <a href="#top" className="hover:opacity-75 transition-opacity">
              Home
            </a>
            <a
              href="#categories"
              className="text-foreground/72 hover:text-foreground transition-colors"
            >
              Categories
            </a>
            <a
              href="#listings"
              className="text-foreground/72 hover:text-foreground transition-colors"
            >
              Marketplace
            </a>
            <a
              href="#sell"
              className="text-foreground/72 hover:text-foreground transition-colors"
            >
              Sell
            </a>
          </nav>

          <a
            href="#sell"
            className="hidden rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 sm:inline-flex"
          >
            Start selling
          </a>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Full-bleed Photographic Hero */}
        <section className="relative overflow-hidden">
          <div className="relative mx-auto max-w-7xl px-4 pt-5 sm:px-6 sm:pt-7">
            <div className="relative min-h-[460px] overflow-hidden rounded-[2rem] border border-foreground/12 shadow-xl sm:min-h-[520px] lg:min-h-[560px]">
              {/* Real background photograph */}
              <Image
                src={assetPath("/images/hero-injera.jpg")}
                alt="Freshly baked Ethiopian teff injera with berbere spice, shiro stew, coffee beans, and a clay jebena"
                fill
                priority
                sizes="(max-width: 1280px) 100vw, 1280px"
                className="object-cover object-[70%_center]"
              />
              {/* Soft warm scrim keeps foreground text razor-sharp across both themes */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#14100E]/92 via-[#14100E]/72 to-[#14100E]/18"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#14100E]/65 via-transparent to-transparent"
              />

              {/* Hero content */}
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

                  {/* Floating glass search + region switcher */}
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

                {/* Subtle hero footer highlights */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#F5EFE6]/80">
                  <span>Fresh Friday batches</span>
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
                Shop by category
              </p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
                Curated essentials from home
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
            {CATEGORIES.map((cat) => {
              const active = category === cat.slug;
              const count = SAMPLE_LISTINGS.filter(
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
                    src={assetPath(cat.image)}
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
                    {count} {count === 1 ? "item" : "items"}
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

        {/* Featured Photographic Listings */}
        <section id="listings" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                Marketplace
              </p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
                Featured near you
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

          <p className="mt-3 text-sm text-foreground/65">
            Showing <span className="font-semibold text-foreground">{visible.length}</span> of{" "}
            {SAMPLE_LISTINGS.length} sample listings
          </p>

          {visible.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-dashed border-foreground/20 bg-surface px-6 py-16 text-center">
              <p className="text-base font-semibold">No listings match your filter.</p>
              <button
                type="button"
                onClick={() => {
                  setRegion("ALL");
                  setCategory("ALL");
                  setQuery("");
                }}
                className="mt-4 rounded-full bg-accent px-5 py-2 text-xs font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((item) => (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-foreground/12 bg-surface transition-all duration-300 hover:-translate-y-1 hover:border-accent/50 hover:shadow-xl"
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <Image
                      src={assetPath(item.image)}
                      alt={item.title}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      style={{ objectPosition: item.imagePosition ?? "center" }}
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#14100E]/45 via-transparent to-transparent"
                    />
                    <span className="absolute left-4 top-4 rounded-full bg-[#FBF8F3]/92 px-3 py-1 font-mono text-[11px] font-bold text-[#231914] shadow-sm">
                      {item.region} · {item.city}
                    </span>
                    <span className="absolute bottom-4 left-4 rounded-full bg-[#14100E]/75 px-3 py-1 text-[11px] font-medium text-[#F5EFE6] backdrop-blur-xs">
                      {item.schedule}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-xs font-semibold uppercase tracking-[0.1em] text-accent">
                      {CATEGORIES.find((c) => c.slug === item.category)?.label}
                    </p>
                    <h3 className="mt-1.5 text-lg font-bold tracking-tight">
                      {item.title}
                    </h3>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-foreground/72">
                      {item.description}
                    </p>

                    <div className="mt-5 flex items-end justify-between border-t border-foreground/12 pt-4">
                      <div>
                        <p className="text-xl font-bold tracking-tight leading-none">
                          {formatPrice(item.price, item.region)}
                        </p>
                        <p className="mt-1 text-xs text-foreground/60">{item.unit}</p>
                      </div>
                      <span className="text-xs font-medium text-foreground/70">
                        {item.seller}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Split-panel editorial community CTA */}
        <section id="sell" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-22">
          <div className="grid overflow-hidden rounded-[2rem] border border-foreground/12 bg-surface lg:grid-cols-2">
            <div className="relative min-h-[280px] lg:min-h-[380px]">
              <Image
                src={assetPath("/images/cat-traditional.jpg")}
                alt="Traditional Ethiopian jebena, sini cups, netela scarf, and woven mesob"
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
                Share your kitchen or craft with your city.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-foreground/75">
                Baking fresh Friday injera in London or packing homemade shiro in
                Seoul? We&apos;ll make listing simple and local for your whole community.
              </p>

              <ul className="mt-6 space-y-2.5 text-sm font-medium">
                {[
                  "Local prices in GBP (£) and KRW (₩)",
                  "Clear pickup or nationwide courier options",
                  "Direct trust with verified community sellers",
                ].map((line) => (
                  <li key={line} className="flex items-center gap-2.5">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href="#listings"
                  className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
                >
                  Explore sample listings
                </a>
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
            <a href="#categories" className="hover:text-foreground">
              Categories
            </a>
            <a href="#listings" className="hover:text-foreground">
              Marketplace
            </a>
            <a href="#sell" className="hover:text-foreground">
              Sell
            </a>
            <Link href="/" className="hover:text-foreground">
              Intro
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
