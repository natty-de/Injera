"use client";

import Link from "next/link";
import { useState } from "react";
import { InjeraIcon } from "@/components/InjeraLogo";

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
}

const CATEGORIES: { slug: Exclude<Category, "ALL">; label: string; note: string }[] = [
  {
    slug: "food-spices",
    label: "Food & Spices",
    note: "Injera, berbere, shiro & coffee",
  },
  {
    slug: "traditional-goods",
    label: "Traditional Goods",
    note: "Habesha kemis, jebena & mesob",
  },
  {
    slug: "mix",
    label: "Mix",
    note: "Bundles, snacks & gift boxes",
  },
];

const SAMPLE_LISTINGS: SampleListing[] = [
  {
    id: "uk-injera",
    title: "Fresh 100% Teff Injera",
    description: "Fermented traditionally for three days and baked fresh every Friday.",
    price: 12,
    unit: "pack of 10",
    region: "UK",
    city: "London",
    category: "food-spices",
    seller: "Selam Kitchen",
  },
  {
    id: "uk-kemis",
    title: "Handwoven Habesha Kemis",
    description: "Lightweight cotton dress with golden tibeb trim for holidays.",
    price: 135,
    unit: "each",
    region: "UK",
    city: "London",
    category: "traditional-goods",
    seller: "Mekdes Atelier",
  },
  {
    id: "uk-buna-box",
    title: "Coffee Ceremony Starter Box",
    description: "Green Yirgacheffe beans, frankincense, and roasted barley kolo.",
    price: 29,
    unit: "box",
    region: "UK",
    city: "Leeds",
    category: "mix",
    seller: "Buna Collective",
  },
  {
    id: "kr-injera",
    title: "Weekend Teff Injera Pack",
    description: "Small-batch injera made in Seoul. Pickup near Itaewon or courier.",
    price: 18000,
    unit: "pack of 6",
    region: "KR",
    city: "Seoul",
    category: "food-spices",
    seller: "Habesha Table Seoul",
  },
  {
    id: "kr-mesob",
    title: "Woven Mesob Serving Basket",
    description: "Handwoven basket with fitted lid sized for apartment dining tables.",
    price: 65000,
    unit: "each",
    region: "KR",
    city: "Ansan",
    category: "traditional-goods",
    seller: "Addis Crafts KR",
  },
  {
    id: "kr-care-box",
    title: "Habesha Care Package",
    description: "Roasted Sidamo coffee, spicy kolo packs, and a light netela scarf.",
    price: 48000,
    unit: "gift box",
    region: "KR",
    city: "Seoul",
    category: "mix",
    seller: "Zema Finds",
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
      const text = `${item.title} ${item.description} ${item.city} ${item.seller}`.toLowerCase();
      if (!text.includes(q)) return false;
    }
    return true;
  });

  const hasFilters = region !== "ALL" || category !== "ALL" || q.length > 0;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Header — leaves right padding so the global Settings icon never overlaps */}
      <header className="sticky top-0 z-30 border-b border-foreground/15 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-4 pl-6 pr-20">
          <Link href="/" className="inline-flex shrink-0 items-center gap-2.5">
            <InjeraIcon className="h-8 w-8" />
            <span className="text-xl font-semibold tracking-tight">Injera</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-6 text-sm font-medium sm:flex">
            <a href="#top" className="hover:opacity-75 transition-opacity">
              Home
            </a>
            <a href="#categories" className="text-foreground/75 hover:text-foreground transition-colors">
              Categories
            </a>
            <a href="#listings" className="text-foreground/75 hover:text-foreground transition-colors">
              Listings
            </a>
            <a href="#sell" className="text-foreground/75 hover:text-foreground transition-colors">
              Sell
            </a>
          </nav>
        </div>
      </header>

      <main id="top" className="mx-auto w-full max-w-6xl flex-1 px-6">
        {/* Hero */}
        <section className="py-16 sm:py-22 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-foreground/65">
            Ethiopian Diaspora Marketplace · UK &amp; South Korea
          </p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">
            Home, closer to wherever you live.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-foreground/75 sm:text-lg">
            A simple marketplace for fresh injera, spices, traditional goods, and
            everyday finds across the United Kingdom and South Korea.
          </p>

          {/* Search */}
          <div className="mt-7 flex items-center gap-2 rounded-full border border-foreground/20 bg-foreground/[0.03] px-4 py-2.5 focus-within:border-accent">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4.5 w-4.5 shrink-0 text-foreground/60"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search injera, kemis, London, Seoul..."
              aria-label="Search listings"
              className="w-full bg-transparent text-sm placeholder:text-foreground/50 focus:outline-none"
            />
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="#listings"
              className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
            >
              Browse listings
            </a>
            <a
              href="#sell"
              className="rounded-full border border-foreground/25 px-6 py-2.5 text-sm font-semibold transition-colors hover:border-accent"
            >
              Post an item
            </a>
          </div>
        </section>

        {/* Categories */}
        <section id="categories" className="border-t border-foreground/12 py-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-2xl font-bold tracking-tight">Categories</h2>
            <div className="inline-flex rounded-full border border-foreground/15 p-1 text-xs font-semibold">
              {(
                [
                  { code: "ALL", label: "All" },
                  { code: "UK", label: "UK (£)" },
                  { code: "KR", label: "Korea (₩)" },
                ] as const
              ).map((r) => (
                <button
                  key={r.code}
                  type="button"
                  onClick={() => setRegion(r.code)}
                  aria-pressed={region === r.code}
                  className={`rounded-full px-3.5 py-1 transition-colors cursor-pointer ${
                    region === r.code
                      ? "bg-foreground text-background"
                      : "text-foreground/70 hover:text-foreground"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {CATEGORIES.map((cat) => {
              const active = category === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => setCategory(active ? "ALL" : cat.slug)}
                  aria-pressed={active}
                  className={`rounded-2xl border p-5 text-left transition-colors cursor-pointer ${
                    active
                      ? "border-accent bg-accent/15"
                      : "border-foreground/15 bg-foreground/[0.02] hover:border-foreground/35"
                  }`}
                >
                  <h3 className="text-base font-semibold">{cat.label}</h3>
                  <p className="mt-1 text-sm text-foreground/70">{cat.note}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Featured Listings */}
        <section id="listings" className="border-t border-foreground/12 py-12">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-bold tracking-tight">Featured listings</h2>
            <div className="flex items-center gap-3 text-xs text-foreground/70">
              <span>
                Showing <strong className="text-foreground">{visible.length}</strong> of{" "}
                {SAMPLE_LISTINGS.length}
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setRegion("ALL");
                    setCategory("ALL");
                    setQuery("");
                  }}
                  className="font-semibold text-foreground underline underline-offset-4 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-foreground/20 p-12 text-center">
              <p className="text-sm text-foreground/75">No sample listings match your filter.</p>
            </div>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col rounded-2xl border border-foreground/15 bg-foreground/[0.02] p-5 transition-colors hover:border-accent"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="rounded-full bg-accent/20 px-2.5 py-0.5 font-semibold">
                      {CATEGORIES.find((c) => c.slug === item.category)?.label}
                    </span>
                    <span className="font-mono font-semibold text-foreground/70">
                      {item.region} · {item.city}
                    </span>
                  </div>

                  <h3 className="mt-4 text-lg font-semibold tracking-tight">{item.title}</h3>
                  <p className="mt-1.5 flex-1 text-sm leading-relaxed text-foreground/70">
                    {item.description}
                  </p>

                  <div className="mt-5 flex items-baseline justify-between border-t border-foreground/12 pt-3">
                    <div>
                      <span className="text-lg font-bold">
                        {formatPrice(item.price, item.region)}
                      </span>
                      <span className="ml-1.5 text-xs text-foreground/65">{item.unit}</span>
                    </div>
                    <span className="text-xs text-foreground/65">{item.seller}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Simple Sell CTA */}
        <section
          id="sell"
          className="my-8 rounded-3xl border border-foreground/15 bg-accent/15 p-8 sm:p-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="max-w-lg">
            <h2 className="text-2xl font-bold tracking-tight">
              Sell to your community
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-foreground/75">
              Selling form and accounts will come next — tell us what fields matter most to you.
            </p>
          </div>
          <a
            href="#listings"
            className="inline-flex shrink-0 items-center justify-center rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90"
          >
            Back to listings
          </a>
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-8 border-t border-foreground/12">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-xs text-foreground/65">
          <span>Injera (working name) · UK (£) &amp; South Korea (₩)</span>
          <span>Standard home page starter · Ready to customize</span>
        </div>
      </footer>
    </div>
  );
}
