"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { HeaderAuthLink } from "@/components/HeaderAuthLink";
import { InjeraIcon } from "@/components/InjeraLogo";
import { getSessionUser, ROLE_META, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import {
  CATEGORY_OPTIONS,
  createListing,
  deleteListing,
  fetchMyListings,
  formatFulfillmentLabel,
  formatListingPrice,
  getCategoryFallbackImage,
  getCategoryLabel,
  REGION_OPTIONS,
  STATUS_META,
  updateListing,
  uploadListingImage,
  type ListingCategory,
  type ListingContactApp,
  type ListingFormInput,
  type ListingFulfillment,
  type ListingRecord,
  type ListingRegion,
  type ListingStatus,
} from "@/lib/listings";

type StudioTab = "listings" | "form";
type StatusFilter = "ALL" | ListingStatus;

const EMPTY_FORM: ListingFormInput = {
  title: "",
  description: "",
  category: "food-spices",
  region: "UK",
  city: "London",
  neighborhood: "",
  price: 12,
  unit: "pack of 10",
  fulfillment: "both",
  schedule: "Order by Thu · Baked Fridays",
  contact_app: "WhatsApp",
  contact_handle: "",
  image_url: null,
  status: "active",
};

export function SellerStudioClient() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [listings, setListings] = useState<ListingRecord[]>([]);
  const [loadingListings, setLoadingListings] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [tab, setTab] = useState<StudioTab>("listings");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ListingFormInput>(EMPTY_FORM);
  const [priceInput, setPriceInput] = useState(String(EMPTY_FORM.price));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadMine = useCallback(async (sellerId: string) => {
    setLoadingListings(true);
    setLoadError("");
    const result = await fetchMyListings(sellerId);
    if (result.ok) {
      setListings(result.listings);
    } else {
      setLoadError(result.error);
    }
    setLoadingListings(false);
  }, []);

  useEffect(() => {
    let active = true;

    void getSessionUser().then((sessionUser) => {
      if (!active) return;
      setUser(sessionUser);
      setAuthReady(true);
      if (sessionUser && (sessionUser.role === "seller" || sessionUser.role === "admin")) {
        void loadMine(sessionUser.id);
      }
    });

    const unsubscribe = subscribeToAuthChanges((sessionUser) => {
      if (!active) return;
      setUser(sessionUser);
      setAuthReady(true);
      if (sessionUser && (sessionUser.role === "seller" || sessionUser.role === "admin")) {
        void loadMine(sessionUser.id);
      } else {
        setListings([]);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadMine]);

  const counts = useMemo(() => {
    return listings.reduce<Record<ListingStatus, number>>(
      (acc, item) => {
        acc[item.status] += 1;
        return acc;
      },
      { active: 0, draft: 0, paused: 0, sold: 0 }
    );
  }, [listings]);

  const visibleListings = useMemo(() => {
    if (statusFilter === "ALL") return listings;
    return listings.filter((item) => item.status === statusFilter);
  }, [listings, statusFilter]);

  function startNewListing() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setPriceInput(String(EMPTY_FORM.price));
    setFormError("");
    setNotice("");
    setTab("form");
  }

  function startEditListing(item: ListingRecord) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      description: item.description,
      category: item.category,
      region: item.region,
      city: item.city,
      neighborhood: item.neighborhood,
      price: item.price,
      unit: item.unit,
      fulfillment: item.fulfillment,
      schedule: item.schedule,
      contact_app: item.contact_app,
      contact_handle: item.contact_handle,
      image_url: item.image_url,
      status: item.status,
    });
    setPriceInput(String(item.price));
    setFormError("");
    setNotice("");
    setTab("form");
  }

  function handleRegionChange(next: ListingRegion) {
    const meta = REGION_OPTIONS.find((r) => r.code === next)!;
    const numeric = Number(priceInput);
    let nextPrice = Number.isFinite(numeric) && numeric > 0 ? numeric : next === "UK" ? 12 : 18000;
    if (next === "KR" && nextPrice < 500) nextPrice = 18000;
    if (next === "UK" && nextPrice > 500) nextPrice = 12;

    setForm((prev) => ({
      ...prev,
      region: next,
      city: prev.city === "London" || prev.city === "Seoul" ? meta.defaultCity : prev.city,
      contact_app: meta.defaultContact,
      price: nextPrice,
    }));
    setPriceInput(String(nextPrice));
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !user) return;
    setFormError("");
    setUploading(true);
    try {
      const result = await uploadListingImage(user.id, file);
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setForm((prev) => ({ ...prev, image_url: result.url }));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setFormError("");
    setNotice("");

    const parsedPrice = Number(priceInput);
    const payload: ListingFormInput = {
      ...form,
      price: Number.isFinite(parsedPrice) ? parsedPrice : 0,
    };

    setSaving(true);
    try {
      const result = editingId
        ? await updateListing(editingId, payload)
        : await createListing(user.id, payload);

      if (!result.ok) {
        setFormError(result.error);
        return;
      }

      if (editingId) {
        setListings((prev) =>
          prev.map((item) => (item.id === editingId ? result.listing : item))
        );
        setNotice("Listing updated.");
      } else {
        setListings((prev) => [result.listing, ...prev]);
        setNotice(
          result.listing.status === "active"
            ? "Published! Your item is now live on /home."
            : "Saved as draft."
        );
      }

      setEditingId(null);
      setForm(EMPTY_FORM);
      setPriceInput(String(EMPTY_FORM.price));
      setTab("listings");
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(item: ListingRecord, nextStatus: ListingStatus) {
    setLoadError("");
    const result = await updateListing(item.id, { status: nextStatus });
    if (!result.ok) {
      setLoadError(result.error);
      return;
    }
    setListings((prev) =>
      prev.map((row) => (row.id === item.id ? result.listing : row))
    );
    setNotice(`Marked "${item.title}" as ${STATUS_META[nextStatus].label.toLowerCase()}.`);
  }

  async function handleDelete(id: string) {
    setLoadError("");
    const result = await deleteListing(id);
    if (!result.ok) {
      setLoadError(result.error);
      return;
    }
    setListings((prev) => prev.filter((row) => row.id !== id));
    setConfirmDeleteId(null);
    setNotice("Listing deleted.");
  }

  const previewImage = form.image_url || getCategoryFallbackImage(form.category);
  const previewPrice = Number(priceInput) > 0 ? Number(priceInput) : 0;
  const canSell = user && (user.role === "seller" || user.role === "admin");

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Sticky header leaving room for global Settings button */}
      <header className="sticky top-0 z-30 border-b border-foreground/12 bg-background/88 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 pl-5 pr-20 sm:pl-8">
          <div className="flex items-center gap-6">
            <Link href="/home" className="inline-flex shrink-0 items-center gap-2.5">
              <InjeraIcon className="h-8 w-8" />
              <span className="text-xl font-semibold tracking-tight">Injera</span>
            </Link>
            <nav aria-label="Seller navigation" className="hidden items-center gap-5 text-sm font-medium sm:flex">
              <Link href="/home" className="text-foreground/70 hover:text-foreground">
                Home
              </Link>
              <span className="text-foreground font-semibold">Seller Studio</span>
            </nav>
          </div>
          <HeaderAuthLink />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
        {!authReady ? (
          <div className="h-56 animate-pulse rounded-[2rem] bg-surface" />
        ) : !user ? (
          <div className="mx-auto max-w-lg rounded-[2rem] border border-foreground/12 bg-surface p-10 text-center">
            <div className="mx-auto inline-flex items-center justify-center">
              <InjeraIcon className="h-14 w-14" />
            </div>
            <h1 className="mt-5 text-2xl font-bold tracking-tight">
              Sign in to open Seller Studio
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-foreground/72">
              Create a Seller account (or sign in) to post fresh injera, spices,
              and traditional goods directly to Injera.
            </p>
            <Link
              href="/login"
              className="mt-6 inline-flex rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:opacity-90"
            >
              Sign in / Create account
            </Link>
          </div>
        ) : !canSell ? (
          <div className="mx-auto max-w-lg rounded-[2rem] border border-foreground/12 bg-surface p-10 text-center">
            <h1 className="text-2xl font-bold tracking-tight">
              Seller access required
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-foreground/72">
              You&apos;re currently signed in as{" "}
              <span className="font-semibold text-foreground">{user.name}</span> (
              {ROLE_META[user.role].label}). Sign up with a Seller account or ask an
              Admin to upgrade your profile role to post listings.
            </p>
            <Link
              href="/home"
              className="mt-6 inline-flex rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:opacity-90"
            >
              Back to Home
            </Link>
          </div>
        ) : (
          <>
            {/* Top Seller Studio header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  Seller Studio · {ROLE_META[user.role].label}
                </p>
                <h1 className="mt-1.5 text-3xl font-bold tracking-tight sm:text-4xl">
                  Manage your shop
                </h1>
                <p className="mt-1.5 text-sm text-foreground/70">
                  Signed in as <span className="font-semibold text-foreground">{user.name}</span>.
                  Active listings show live on <Link href="/home" className="underline underline-offset-4 hover:text-foreground">Home</Link>.
                </p>
              </div>

              <button
                type="button"
                onClick={startNewListing}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90 cursor-pointer"
              >
                <span aria-hidden="true">+</span>
                <span>New listing</span>
              </button>
            </div>

            {/* Stats row */}
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
              {(["active", "draft", "paused", "sold"] as ListingStatus[]).map((st) => (
                <div
                  key={st}
                  className="rounded-2xl border border-foreground/12 bg-surface p-4 sm:p-5"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-foreground/60">
                    {STATUS_META[st].label}
                  </p>
                  <p className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                    {counts[st]}
                  </p>
                </div>
              ))}
            </div>

            {/* Tabs */}
            <div className="mt-8 flex items-center gap-2 border-b border-foreground/12 pb-3">
              <button
                type="button"
                onClick={() => setTab("listings")}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                  tab === "listings"
                    ? "bg-foreground text-background"
                    : "text-foreground/70 hover:bg-surface hover:text-foreground"
                }`}
              >
                My Listings ({listings.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  if (tab !== "form") startNewListing();
                }}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                  tab === "form"
                    ? "bg-foreground text-background"
                    : "text-foreground/70 hover:bg-surface hover:text-foreground"
                }`}
              >
                {editingId ? "Edit Listing" : "New Listing"}
              </button>
            </div>

            {notice && (
              <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-medium text-foreground">
                <span>{notice}</span>
                <button
                  type="button"
                  onClick={() => setNotice("")}
                  className="text-xs font-semibold underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {loadError && (
              <p className="mt-5 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-medium text-foreground">
                {loadError}
              </p>
            )}

            {tab === "listings" ? (
              <section className="mt-6">
                {/* Status filter pills */}
                <div className="flex flex-wrap gap-2">
                  {(["ALL", "active", "draft", "paused", "sold"] as StatusFilter[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                        statusFilter === st
                          ? "bg-accent text-accent-ink"
                          : "border border-foreground/15 bg-surface text-foreground/75 hover:text-foreground"
                      }`}
                    >
                      {st === "ALL" ? `All (${listings.length})` : `${STATUS_META[st].label} (${counts[st]})`}
                    </button>
                  ))}
                </div>

                {loadingListings ? (
                  <div className="mt-6 h-40 animate-pulse rounded-3xl bg-surface" />
                ) : visibleListings.length === 0 ? (
                  <div className="mt-6 rounded-[2rem] border border-dashed border-foreground/22 bg-surface px-6 py-14 text-center">
                    <div className="mx-auto inline-flex items-center justify-center">
                      <InjeraIcon className="h-12 w-12" />
                    </div>
                    <h2 className="mt-4 text-xl font-bold tracking-tight">
                      {listings.length === 0
                        ? "No listings in your shop yet"
                        : "No listings match this status"}
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm text-foreground/70">
                      {listings.length === 0
                        ? "Add your first item with a photo, price in £ or ₩, and pickup/delivery notes."
                        : "Switch the status filter above or create a new listing."}
                    </p>
                    <button
                      type="button"
                      onClick={startNewListing}
                      className="mt-6 rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
                    >
                      + Create your first listing
                    </button>
                  </div>
                ) : (
                  <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleListings.map((item) => (
                      <article
                        key={item.id}
                        className="flex flex-col overflow-hidden rounded-3xl border border-foreground/12 bg-surface"
                      >
                        <div className="relative aspect-[4/3] overflow-hidden bg-background">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.image_url || getCategoryFallbackImage(item.category)}
                            alt={item.title}
                            className="h-full w-full object-cover"
                          />
                          <span
                            className={`absolute left-3.5 top-3.5 rounded-full px-3 py-1 text-[11px] font-bold shadow-sm ${
                              item.status === "active"
                                ? "bg-accent text-accent-ink"
                                : "bg-background/92 text-foreground"
                            }`}
                          >
                            {STATUS_META[item.status].label}
                          </span>
                          <span className="absolute right-3.5 top-3.5 rounded-full bg-background/92 px-2.5 py-1 font-mono text-[11px] font-bold text-foreground shadow-sm">
                            {item.region}
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col p-5">
                          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                            {getCategoryLabel(item.category)}
                          </p>
                          <h3 className="mt-1 text-lg font-bold tracking-tight">
                            {item.title}
                          </h3>
                          <p className="mt-1 text-xs text-foreground/65">
                            {item.city}
                            {item.neighborhood ? ` · ${item.neighborhood}` : ""} ·{" "}
                            {formatFulfillmentLabel(item.fulfillment)}
                          </p>

                          <div className="mt-4 flex items-baseline justify-between border-t border-foreground/12 pt-3">
                            <span className="text-lg font-bold">
                              {formatListingPrice(item.price, item.region)}
                            </span>
                            <span className="text-xs text-foreground/60">{item.unit}</span>
                          </div>

                          <div className="mt-4 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditListing(item)}
                              className="rounded-full border border-foreground/20 bg-background px-3 py-1 text-xs font-semibold hover:border-accent cursor-pointer"
                            >
                              Edit
                            </button>

                            {item.status !== "active" && (
                              <button
                                type="button"
                                onClick={() => void handleQuickStatus(item, "active")}
                                className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
                              >
                                Publish
                              </button>
                            )}
                            {item.status === "active" && (
                              <button
                                type="button"
                                onClick={() => void handleQuickStatus(item, "paused")}
                                className="rounded-full border border-foreground/20 bg-background px-3 py-1 text-xs font-semibold hover:border-accent cursor-pointer"
                              >
                                Pause
                              </button>
                            )}
                            {item.status !== "sold" && (
                              <button
                                type="button"
                                onClick={() => void handleQuickStatus(item, "sold")}
                                className="rounded-full border border-foreground/20 bg-background px-3 py-1 text-xs font-semibold hover:border-accent cursor-pointer"
                              >
                                Mark sold
                              </button>
                            )}

                            {confirmDeleteId === item.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleDelete(item.id)}
                                  className="rounded-full bg-foreground px-3 py-1 text-xs font-semibold text-background cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 text-xs text-foreground/70 hover:text-foreground cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="ml-auto px-2 py-1 text-xs font-semibold text-foreground/60 hover:text-foreground cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              /* Create / Edit Listing Form + Live Card Preview */
              <section className="mt-6 grid gap-8 lg:grid-cols-12">
                <form
                  onSubmit={handleSubmit}
                  className="space-y-5 rounded-[2rem] border border-foreground/12 bg-surface p-6 sm:p-8 lg:col-span-7"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold tracking-tight">
                      {editingId ? "Edit listing" : "Create a new listing"}
                    </h2>
                    {editingId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setTab("listings");
                        }}
                        className="text-xs font-semibold underline cursor-pointer"
                      >
                        Cancel edit
                      </button>
                    )}
                  </div>

                  {/* Real Photo Upload */}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Item photo (optional · JPEG, PNG, WebP · max 5 MB)
                    </label>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-full border border-foreground/22 bg-background px-4 py-2 text-xs font-semibold transition-colors hover:border-accent disabled:opacity-50 cursor-pointer"
                      >
                        {uploading ? "Uploading..." : form.image_url ? "Replace photo" : "Upload photo"}
                      </button>
                      {form.image_url && (
                        <button
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, image_url: null }))}
                          className="text-xs font-semibold text-foreground/65 underline hover:text-foreground cursor-pointer"
                        >
                          Remove photo
                        </button>
                      )}
                      {!form.image_url && (
                        <span className="text-xs text-foreground/55">
                          Uses the category photo if left empty.
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="seller-title" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Title *
                    </label>
                    <input
                      id="seller-title"
                      type="text"
                      required
                      maxLength={120}
                      value={form.title}
                      onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                      placeholder="e.g. Fresh Friday Teff Injera"
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="seller-category" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Category
                      </label>
                      <select
                        id="seller-category"
                        value={form.category}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            category: e.target.value as ListingCategory,
                          }))
                        }
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      >
                        {CATEGORY_OPTIONS.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Region &amp; Currency
                      </p>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        {REGION_OPTIONS.map((r) => (
                          <button
                            key={r.code}
                            type="button"
                            onClick={() => handleRegionChange(r.code)}
                            className={`rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                              form.region === r.code
                                ? "border-accent bg-accent text-accent-ink"
                                : "border-foreground/15 bg-background hover:border-accent"
                            }`}
                          >
                            {r.code === "UK" ? "UK (£)" : "Korea (₩)"}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="seller-city" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        City *
                      </label>
                      <input
                        id="seller-city"
                        type="text"
                        required
                        value={form.city}
                        onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
                        placeholder="London or Seoul"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="seller-neighborhood" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Neighborhood (optional)
                      </label>
                      <input
                        id="seller-neighborhood"
                        type="text"
                        value={form.neighborhood}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, neighborhood: e.target.value }))
                        }
                        placeholder="Peckham or Itaewon"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="seller-price" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Price ({form.region === "UK" ? "£" : "₩"}) *
                      </label>
                      <input
                        id="seller-price"
                        type="number"
                        required
                        min="1"
                        step={form.region === "UK" ? "0.5" : "500"}
                        value={priceInput}
                        onChange={(e) => {
                          setPriceInput(e.target.value);
                          setForm((prev) => ({ ...prev, price: Number(e.target.value) || 0 }));
                        }}
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="seller-unit" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Unit / Pack size *
                      </label>
                      <input
                        id="seller-unit"
                        type="text"
                        required
                        value={form.unit}
                        onChange={(e) => setForm((prev) => ({ ...prev, unit: e.target.value }))}
                        placeholder="pack of 10, 500g, each"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="seller-fulfillment" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Handover
                      </label>
                      <select
                        id="seller-fulfillment"
                        value={form.fulfillment}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            fulfillment: e.target.value as ListingFulfillment,
                          }))
                        }
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      >
                        <option value="both">Pickup &amp; Delivery</option>
                        <option value="pickup">Pickup only</option>
                        <option value="delivery">Delivery only</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="seller-schedule" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Availability / schedule
                      </label>
                      <input
                        id="seller-schedule"
                        type="text"
                        value={form.schedule}
                        onChange={(e) => setForm((prev) => ({ ...prev, schedule: e.target.value }))}
                        placeholder="Baked Fridays · Sat pickup"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="seller-contact-app" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Contact app
                      </label>
                      <select
                        id="seller-contact-app"
                        value={form.contact_app}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            contact_app: e.target.value as ListingContactApp,
                          }))
                        }
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      >
                        <option value="WhatsApp">WhatsApp</option>
                        <option value="Telegram">Telegram</option>
                        <option value="KakaoTalk">KakaoTalk</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="seller-contact-handle" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Phone or handle (optional)
                      </label>
                      <input
                        id="seller-contact-handle"
                        type="text"
                        value={form.contact_handle}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, contact_handle: e.target.value }))
                        }
                        placeholder="@yourhandle"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="seller-description" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Description
                    </label>
                    <textarea
                      id="seller-description"
                      rows={3}
                      maxLength={2000}
                      value={form.description}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, description: e.target.value }))
                      }
                      placeholder="Ingredients, freshness, sizing, or meetup landmark..."
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Visibility
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(["active", "draft", "paused", "sold"] as ListingStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, status: st }))}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            form.status === st
                              ? "bg-foreground text-background"
                              : "border border-foreground/15 bg-background text-foreground/75 hover:text-foreground"
                          }`}
                        >
                          {STATUS_META[st].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {formError && (
                    <p className="rounded-2xl border border-accent/40 bg-accent/12 px-4 py-2.5 text-xs font-semibold text-foreground">
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={saving || uploading}
                    className="w-full rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    {saving
                      ? "Saving..."
                      : editingId
                        ? "Save changes"
                        : form.status === "active"
                          ? "Publish listing"
                          : "Save draft"}
                  </button>
                </form>

                {/* Live card preview */}
                <aside className="lg:col-span-5">
                  <div className="sticky top-24">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-foreground/60">
                      Live preview (how buyers see it)
                    </p>
                    <article className="mt-3 overflow-hidden rounded-3xl border border-foreground/12 bg-surface shadow-sm">
                      <div className="relative aspect-[4/3] overflow-hidden bg-background">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={previewImage}
                          alt="Listing preview"
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#14100E]/45 via-transparent to-transparent" />
                        <span className="absolute left-4 top-4 rounded-full bg-[#FBF8F3]/92 px-3 py-1 font-mono text-[11px] font-bold text-[#231914]">
                          {form.region} · {form.city || "City"}
                          {form.neighborhood ? ` · ${form.neighborhood}` : ""}
                        </span>
                        {form.schedule && (
                          <span className="absolute bottom-4 left-4 rounded-full bg-[#14100E]/75 px-3 py-1 text-[11px] font-medium text-[#F5EFE6]">
                            {form.schedule}
                          </span>
                        )}
                      </div>
                      <div className="p-5">
                        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-accent">
                          {getCategoryLabel(form.category)}
                        </p>
                        <h3 className="mt-1.5 text-lg font-bold tracking-tight">
                          {form.title.trim() || "Your item title"}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-foreground/72">
                          {form.description.trim() || "Add a short helpful description for your buyers."}
                        </p>
                        <div className="mt-5 flex items-end justify-between border-t border-foreground/12 pt-4">
                          <div>
                            <p className="text-xl font-bold leading-none">
                              {formatListingPrice(previewPrice, form.region)}
                            </p>
                            <p className="mt-1 text-xs text-foreground/60">
                              {form.unit || "each"}
                            </p>
                          </div>
                          <span className="text-xs font-medium text-foreground/70">
                            {user.name}
                          </span>
                        </div>
                      </div>
                    </article>
                  </div>
                </aside>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
