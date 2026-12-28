"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ListingCard, listingHref } from "@/components/ListingCard";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ART_OPTIONS, CATEGORIES, REGIONS } from "@/lib/data";
import { getText } from "@/lib/i18n";
import { useMarketplace } from "@/lib/store";
import type {
  ArtKind,
  CategorySlug,
  ContactApp,
  FulfillmentMode,
  Listing,
  RegionCode,
} from "@/lib/types";

export function SellClient() {
  const { locale, addCustomListing, customListings, deleteCustomListing, hydrated } =
    useMarketplace();
  const t = getText(locale);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<CategorySlug>("food-spices");
  const [region, setRegion] = useState<RegionCode>("UK");
  const [city, setCity] = useState("London");
  const [neighborhood, setNeighborhood] = useState("");
  const [price, setPrice] = useState("15");
  const [unit, setUnit] = useState("pack of 10");
  const [fulfillment, setFulfillment] = useState<FulfillmentMode>("both");
  const [schedule, setSchedule] = useState("Ready on weekends");
  const [sellerName, setSellerName] = useState("");
  const [contactApp, setContactApp] = useState<ContactApp>("WhatsApp");
  const [contactHandle, setContactHandle] = useState("");
  const [description, setDescription] = useState("");
  const [art, setArt] = useState<ArtKind>("injera");
  const [error, setError] = useState("");

  function handleRegionChange(next: RegionCode) {
    setRegion(next);
    setCity(REGIONS[next].cities[0]);
    setContactApp(REGIONS[next].defaultContact);
    if (next === "KR" && Number(price) < 500) {
      setPrice("20000");
    } else if (next === "UK" && Number(price) > 500) {
      setPrice("15");
    }
  }

  const parsedPrice = Number.isFinite(Number(price)) && Number(price) > 0 ? Number(price) : 0;

  const previewListing: Listing = {
    id: "preview",
    title: title.trim() || "Fresh homemade injera",
    description: description.trim() || "Soft, tangy batch made with care.",
    details: [],
    price: parsedPrice || (region === "UK" ? 15 : 20000),
    unit: unit.trim() || "each",
    region,
    city: city.trim() || REGIONS[region].cities[0],
    neighborhood: neighborhood.trim() || undefined,
    category,
    fulfillment,
    schedule: schedule.trim() || "Message seller to confirm",
    sellerId: "community-seller",
    sellerName: sellerName.trim() || "Your Name",
    sellerRating: 5.0,
    sellerVerified: false,
    contactApp,
    contactHandle: contactHandle.trim() || "@yourhandle",
    art,
    badge: "New",
    createdAt: "",
    isCustom: true,
  };

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Please enter a short item title.");
      return;
    }
    if (!parsedPrice) {
      setError("Please enter a valid price greater than 0.");
      return;
    }
    if (!sellerName.trim()) {
      setError("Please add your name or kitchen/shop name.");
      return;
    }
    setError("");

    const newListing: Listing = {
      ...previewListing,
      id: `custom-${Date.now()}`,
      sellerId: `custom-seller-${sellerName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      details: [
        `${fulfillment === "both" ? "Local pickup and delivery available" : fulfillment === "pickup" ? "Local pickup only" : "Delivery available"}`,
        `Posted by community member via ${contactApp}`,
      ],
      createdAt: new Date().toISOString().slice(0, 10),
      isCustom: true,
    };

    addCustomListing(newListing);
    setTitle("");
    setDescription("");
    setNeighborhood("");
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 sm:px-6 sm:pt-12">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            {t.sellTitle}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {t.sellSubtitle}
          </p>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          {/* Simple Mercari-style form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-5 rounded-3xl border border-border-subtle bg-surface p-5 sm:p-7 lg:col-span-7"
          >
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Item title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Fresh Friday Teff Injera"
                className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategorySlug)}
                  className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  Region &amp; Currency
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(["UK", "KR"] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleRegionChange(code)}
                      className={`rounded-2xl border px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                        region === code
                          ? "border-accent bg-accent text-accent-ink"
                          : "border-border-subtle bg-background text-foreground hover:border-accent"
                      }`}
                    >
                      {code === "UK" ? "UK (£)" : "Korea (₩)"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="London / Seoul"
                  className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  Neighborhood (optional)
                </label>
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  placeholder="Peckham / Itaewon"
                  className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  Price ({REGIONS[region].currencySymbol}) *
                </label>
                <input
                  type="number"
                  min="1"
                  step={region === "UK" ? "0.5" : "500"}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  Unit / Pack size
                </label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="pack of 10, 500g, each"
                  className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  {t.fulfillmentLabel}
                </label>
                <select
                  value={fulfillment}
                  onChange={(e) => setFulfillment(e.target.value as FulfillmentMode)}
                  className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="both">{t.both}</option>
                  <option value="pickup">{t.pickup}</option>
                  <option value="delivery">{t.delivery}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  Availability / schedule
                </label>
                <input
                  type="text"
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value)}
                  placeholder="Baked Fridays · Sat pickup"
                  className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Icon illustration
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {ART_OPTIONS.map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => setArt(opt.kind)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      art === opt.kind
                        ? "bg-foreground text-background"
                        : "border border-border-subtle bg-background text-muted hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  Your name / shop *
                </label>
                <input
                  type="text"
                  value={sellerName}
                  onChange={(e) => setSellerName(e.target.value)}
                  placeholder="e.g. Marta Kitchen"
                  className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  Contact app
                </label>
                <select
                  value={contactApp}
                  onChange={(e) => setContactApp(e.target.value as ContactApp)}
                  className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Telegram">Telegram</option>
                  <option value="KakaoTalk">KakaoTalk</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  Handle (optional)
                </label>
                <input
                  type="text"
                  value={contactHandle}
                  onChange={(e) => setContactHandle(e.target.value)}
                  placeholder="@handle"
                  className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Short description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Share freshness, size, ingredients, or pickup landmark..."
                className="mt-1.5 w-full rounded-2xl border border-border-subtle bg-background px-4 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-2xl border border-foreground/30 bg-accent-soft px-4 py-2.5 text-xs font-semibold text-foreground">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90 cursor-pointer"
            >
              {t.publishListing}
            </button>
          </form>

          {/* Live card preview */}
          <aside className="lg:col-span-5">
            <div className="sticky top-24">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                {t.previewLabel}
              </p>
              <div className="mt-3 pointer-events-none max-w-sm">
                <ListingCard listing={previewListing} />
              </div>
              <p className="mt-3 text-xs text-muted">
                Real photo upload, accounts, and seller verification will plug in when we connect the database.
              </p>
            </div>
          </aside>
        </div>

        {/* Manage user's custom listings */}
        {hydrated && customListings.length > 0 && (
          <section className="mt-14">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {t.yourListings} ({customListings.length})
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {customListings.map((item) => (
                <div key={item.id} className="space-y-2">
                  <ListingCard listing={item} />
                  <div className="flex items-center justify-between px-1 text-xs">
                    <Link
                      href={listingHref(item)}
                      className="font-semibold text-foreground underline underline-offset-4"
                    >
                      Open details
                    </Link>
                    <button
                      type="button"
                      onClick={() => deleteCustomListing(item.id)}
                      className="font-semibold text-muted hover:text-foreground cursor-pointer"
                    >
                      {t.deleteListing}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
