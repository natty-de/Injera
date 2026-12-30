"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmDialog } from "@/components/ConfirmDialog";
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
import {
  fetchSellerOrders,
  ORDER_STATUS_META,
  PAYMENT_METHOD_META,
  updateOrderStatus,
  type OrderRecord,
  type OrderStatus,
} from "@/lib/orders";
import { compressImageFile } from "@/lib/image-compress";
import {
  addListingPhoto,
  deleteListingPhoto,
  fetchListingPhotos,
  HOLIDAY_COLLECTIONS,
  type HolidaySlug,
  type ListingPhotoRecord,
} from "@/lib/phase6";
import { fetchMyShop, upsertMyShop, type ShopFormInput } from "@/lib/shops";

type StudioTab = "inventory" | "form" | "orders" | "shop";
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
  stock_qty: 10,
  max_per_buyer: 50,
  sku: "",
  origin: "",
  ingredients: "",
  freshness_note: "",
  fulfillment: "both",
  schedule: "Order by Thu · Baked Fridays",
  contact_app: "WhatsApp",
  contact_handle: "",
  image_url: null,
  status: "active",
};

const EMPTY_SHOP: ShopFormInput = {
  shop_name: "",
  tagline: "",
  description: "",
  region: "UK",
  city: "London",
  neighborhood: "",
  opening_hours: "Fri–Sun · 9am–6pm",
  pickup_note: "",
  delivery_note: "",
  contact_app: "WhatsApp",
  contact_handle: "",
};

export function SellerStudioClient() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [listings, setListings] = useState<ListingRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [shopForm, setShopForm] = useState<ShopFormInput>(EMPTY_SHOP);
  const [hasShop, setHasShop] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");
  const [notice, setNotice] = useState("");

  const [tab, setTab] = useState<StudioTab>("inventory");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ListingFormInput>(EMPTY_FORM);
  const [priceInput, setPriceInput] = useState(String(EMPTY_FORM.price));
  const [stockInput, setStockInput] = useState(String(EMPTY_FORM.stock_qty));
  const [maxPerBuyerInput, setMaxPerBuyerInput] = useState(
    String(EMPTY_FORM.max_per_buyer)
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingShop, setSavingShop] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmCancelOrder, setConfirmCancelOrder] = useState<OrderRecord | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [extraPhotos, setExtraPhotos] = useState<ListingPhotoRecord[]>([]);
  const [extraPhotoMsg, setExtraPhotoMsg] = useState("");
  const extraFileRef = useRef<HTMLInputElement>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadAll = useCallback(async (sessionUser: SessionUser) => {
    setLoadingData(true);
    setErrorBanner("");
    const [listingRes, shopRes, sellerOrdersRes] = await Promise.all([
      fetchMyListings(sessionUser.id),
      fetchMyShop(sessionUser.id),
      fetchSellerOrders(sessionUser.id),
    ]);

    if (listingRes.ok) setListings(listingRes.listings);
    else setErrorBanner(listingRes.error);

    if (sellerOrdersRes.ok) setOrders(sellerOrdersRes.orders);
    else setErrorBanner((prev) => prev || sellerOrdersRes.error);

    if (shopRes) {
      setHasShop(true);
      setShopForm({
        shop_name: shopRes.shop_name,
        tagline: shopRes.tagline,
        description: shopRes.description,
        region: shopRes.region,
        city: shopRes.city,
        neighborhood: shopRes.neighborhood,
        opening_hours: shopRes.opening_hours,
        pickup_note: shopRes.pickup_note,
        delivery_note: shopRes.delivery_note,
        contact_app: shopRes.contact_app,
        contact_handle: shopRes.contact_handle,
      });
    } else {
      setHasShop(false);
      setShopForm((prev) => ({
        ...prev,
        shop_name: prev.shop_name || sessionUser.name,
      }));
    }

    setLoadingData(false);
  }, []);

  useEffect(() => {
    let active = true;

    void getSessionUser().then((sessionUser) => {
      if (!active) return;
      setUser(sessionUser);
      setAuthReady(true);
      if (sessionUser && (sessionUser.role === "seller" || sessionUser.role === "admin")) {
        void loadAll(sessionUser);
      }
    });

    const unsubscribe = subscribeToAuthChanges((sessionUser) => {
      if (!active) return;
      setUser(sessionUser);
      setAuthReady(true);
      if (sessionUser && (sessionUser.role === "seller" || sessionUser.role === "admin")) {
        void loadAll(sessionUser);
      } else {
        setListings([]);
        setOrders([]);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadAll]);

  const counts = useMemo(() => {
    const statusCounts: Record<ListingStatus, number> = {
      active: 0,
      draft: 0,
      paused: 0,
      sold: 0,
    };
    let lowStock = 0;
    for (const item of listings) {
      statusCounts[item.status] += 1;
      if (item.status === "active" && item.stock_qty <= 3) lowStock += 1;
    }
    const openOrders = orders.filter(
      (o) => o.status !== "completed" && o.status !== "cancelled"
    ).length;
    return { ...statusCounts, lowStock, openOrders };
  }, [listings, orders]);

  const visibleListings = useMemo(() => {
    if (statusFilter === "ALL") return listings;
    return listings.filter((item) => item.status === statusFilter);
  }, [listings, statusFilter]);

  function startNewListing() {
    setEditingId(null);
    const nextBase: ListingFormInput = {
      ...EMPTY_FORM,
      region: shopForm.region,
      city: shopForm.city || (shopForm.region === "UK" ? "London" : "Seoul"),
      neighborhood: shopForm.neighborhood,
      contact_app: shopForm.contact_app,
      contact_handle: shopForm.contact_handle,
      price: shopForm.region === "UK" ? 12 : 18000,
    };
    setForm(nextBase);
    setPriceInput(String(nextBase.price));
    setStockInput(String(nextBase.stock_qty));
    setMaxPerBuyerInput(String(nextBase.max_per_buyer));
    setExtraPhotos([]);
    setExtraPhotoMsg("");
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
      stock_qty: item.stock_qty,
      max_per_buyer: item.max_per_buyer,
      sku: item.sku,
      origin: item.origin,
      ingredients: item.ingredients,
      freshness_note: item.freshness_note,
      fulfillment: item.fulfillment,
      schedule: item.schedule,
      contact_app: item.contact_app,
      contact_handle: item.contact_handle,
      image_url: item.image_url,
      status: item.status,
      collection_slug: item.collection_slug ?? null,
      order_by_date: item.order_by_date ?? "",
    });
    setPriceInput(String(item.price));
    setStockInput(String(item.stock_qty));
    setMaxPerBuyerInput(String(item.max_per_buyer));
    setExtraPhotoMsg("");
    void fetchListingPhotos(item.id).then((res) => {
      if (res.ok) setExtraPhotos(res.photos);
      else setExtraPhotos([]);
    });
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
      const compressed = await compressImageFile(file);
      const result = await uploadListingImage(user.id, compressed);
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
    const parsedStock = Math.max(0, Math.floor(Number(stockInput)));
    const parsedMax = Number(maxPerBuyerInput);
    const payload: ListingFormInput = {
      ...form,
      price: Number.isFinite(parsedPrice) ? parsedPrice : 0,
      stock_qty: Number.isFinite(parsedStock) ? parsedStock : 0,
      max_per_buyer: Number.isFinite(parsedMax) ? parsedMax : 50,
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
        setNotice("Item updated.");
      } else {
        setListings((prev) => [result.listing, ...prev]);
        setNotice(
          result.listing.status === "active"
            ? "Published! Your item is now live in Shop & Home."
            : "Saved as draft."
        );
      }

      setEditingId(null);
      setTab("inventory");
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStock(item: ListingRecord, delta: number) {
    const nextQty = Math.max(0, item.stock_qty + delta);
    const result = await updateListing(item.id, { stock_qty: nextQty });
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }
    setListings((prev) => prev.map((row) => (row.id === item.id ? result.listing : row)));
  }

  async function handleDuplicateListing(item: ListingRecord) {
    if (!user) return;
    setErrorBanner("");
    const result = await createListing(user.id, {
      title: `${item.title} (Copy)`.slice(0, 120),
      description: item.description,
      category: item.category,
      region: item.region,
      city: item.city,
      neighborhood: item.neighborhood,
      price: item.price,
      unit: item.unit,
      stock_qty: item.stock_qty,
      max_per_buyer: item.max_per_buyer,
      sku: item.sku,
      origin: item.origin,
      ingredients: item.ingredients,
      freshness_note: item.freshness_note,
      fulfillment: item.fulfillment,
      schedule: item.schedule,
      contact_app: item.contact_app,
      contact_handle: item.contact_handle,
      image_url: item.image_url,
      status: "draft",
    });
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }
    setListings((prev) => [result.listing, ...prev]);
    setNotice(`Duplicated "${item.title}" as a draft.`);
  }

  async function handleBulkStatus(targetStatus: "active" | "paused") {
    const targets = visibleListings.filter((l) => l.status !== targetStatus);
    if (targets.length === 0) return;
    setBulkBusy(true);
    setErrorBanner("");
    try {
      const updated = new Map<string, ListingRecord>();
      for (const item of targets) {
        const res = await updateListing(item.id, { status: targetStatus });
        if (!res.ok) {
          setErrorBanner(res.error);
          break;
        }
        updated.set(item.id, res.listing);
      }
      if (updated.size > 0) {
        setListings((prev) => prev.map((row) => updated.get(row.id) ?? row));
        setNotice(
          `Updated ${updated.size} item(s) to ${targetStatus === "active" ? "active" : "paused"}.`
        );
      }
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleQuickStatus(item: ListingRecord, nextStatus: ListingStatus) {
    setErrorBanner("");
    const result = await updateListing(item.id, { status: nextStatus });
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }
    setListings((prev) => prev.map((row) => (row.id === item.id ? result.listing : row)));
    setNotice(`Marked "${item.title}" as ${STATUS_META[nextStatus].label.toLowerCase()}.`);
  }

  async function handleDelete(id: string) {
    setErrorBanner("");
    const result = await deleteListing(id);
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }
    setListings((prev) => prev.filter((row) => row.id !== id));
    setConfirmDeleteId(null);
    setNotice("Item deleted from your shop.");
  }

  async function handleOrderUpdate(
    order: OrderRecord,
    nextStatus: OrderStatus,
    markPaid?: boolean
  ) {
    const result = await updateOrderStatus(
      order.id,
      nextStatus,
      markPaid ? "paid" : undefined
    );
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }
    setOrders((prev) =>
      prev.map((row) =>
        row.id === order.id
          ? {
              ...row,
              status: nextStatus,
              payment_status: markPaid ? "paid" : row.payment_status,
            }
          : row
      )
    );
    setNotice(`Order updated to ${ORDER_STATUS_META[nextStatus]}.`);
  }

  async function handleSaveShop(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setErrorBanner("");
    setNotice("");
    setSavingShop(true);
    try {
      const result = await upsertMyShop(user.id, shopForm);
      if (!result.ok) {
        setErrorBanner(result.error);
        return;
      }
      setHasShop(true);
      setNotice("Shop profile saved!");
    } finally {
      setSavingShop(false);
    }
  }

  const previewImage = form.image_url || getCategoryFallbackImage(form.category);
  const previewPrice = Number(priceInput) > 0 ? Number(priceInput) : 0;
  const canSell = user && (user.role === "seller" || user.role === "admin");

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {!authReady ? (
          <div className="h-56 animate-pulse rounded-[2rem] bg-surface" />
        ) : !user ? (
          <div className="mx-auto max-w-lg rounded-[2rem] border border-foreground/12 bg-surface p-10 text-center">
            <div className="mx-auto inline-flex items-center justify-center">
              <InjeraIcon className="h-14 w-14" />
            </div>
            <h1 className="mt-5 text-2xl font-bold tracking-tight">
              Sign in to open My Shop
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-foreground/72">
              Create a Seller account to manage your inventory, track stock, receive
              orders, and respond to buyer demands.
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
            <h1 className="text-2xl font-bold tracking-tight">Seller access required</h1>
            <p className="mt-2.5 text-sm leading-relaxed text-foreground/72">
              You&apos;re signed in as{" "}
              <span className="font-semibold text-foreground">{user.name}</span> (
              {ROLE_META[user.role].label}). Buyers can browse items in{" "}
              <Link href="/shop" className="underline">Shop</Link> or post requests in{" "}
              <Link href="/demands" className="underline">Demands</Link>.
            </p>
            <Link
              href="/shop"
              className="mt-6 inline-flex rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:opacity-90"
            >
              Go to Shop
            </Link>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  My Shop · {ROLE_META[user.role].label}
                </p>
                <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
                  {hasShop ? shopForm.shop_name : `${user.name}'s Shop`}
                </h1>
                <p className="mt-1 text-sm text-foreground/70">
                  Manage detailed inventory, stock quantities, incoming orders, and your
                  public shop profile.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/seller/dashboard"
                  className="rounded-full border border-foreground/20 bg-surface px-4 py-2.5 text-sm font-semibold hover:border-accent"
                >
                  Dashboard
                </Link>
                <Link
                  href="/seller/orders"
                  className="rounded-full border border-foreground/20 bg-surface px-4 py-2.5 text-sm font-semibold hover:border-accent"
                >
                  Orders
                </Link>
                <Link
                  href="/seller/offers"
                  className="rounded-full border border-foreground/20 bg-surface px-4 py-2.5 text-sm font-semibold hover:border-accent"
                >
                  Offers
                </Link>
                <button
                  type="button"
                  onClick={startNewListing}
                  className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
                >
                  + Add item
                </button>
              </div>
            </div>

            {/* KPI Stats */}
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
              <div className="rounded-2xl border border-foreground/12 bg-surface p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-foreground/60">
                  Active items
                </p>
                <p className="mt-2 text-2xl font-bold sm:text-3xl">{counts.active}</p>
              </div>
              <div className="rounded-2xl border border-foreground/12 bg-surface p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-foreground/60">
                  Low stock (≤ 3)
                </p>
                <p className="mt-2 text-2xl font-bold sm:text-3xl">{counts.lowStock}</p>
              </div>
              <div className="rounded-2xl border border-foreground/12 bg-surface p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-foreground/60">
                  Drafts
                </p>
                <p className="mt-2 text-2xl font-bold sm:text-3xl">{counts.draft}</p>
              </div>
              <div className="rounded-2xl border border-foreground/12 bg-surface p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-foreground/60">
                  Open orders
                </p>
                <p className="mt-2 text-2xl font-bold sm:text-3xl">{counts.openOrders}</p>
              </div>
            </div>

            {/* Tabs */}
            <div className="mt-8 flex flex-wrap items-center gap-2 border-b border-foreground/12 pb-3">
              {(
                [
                  { id: "inventory", label: `Inventory (${listings.length})` },
                  { id: "form", label: editingId ? "Edit Item" : "Add Item" },
                  { id: "orders", label: `Orders (${orders.length})` },
                  { id: "shop", label: "Shop Profile" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (t.id === "form" && tab !== "form" && !editingId) startNewListing();
                    else setTab(t.id);
                  }}
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                    tab === t.id
                      ? "bg-foreground text-background"
                      : "text-foreground/72 hover:bg-surface hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {notice && (
              <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-medium">
                <span>{notice}</span>
                <button type="button" onClick={() => setNotice("")} className="text-xs font-semibold underline cursor-pointer">
                  Dismiss
                </button>
              </div>
            )}
            {errorBanner && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-medium">
                <span>{errorBanner}</span>
                {user && (
                  <button
                    type="button"
                    onClick={() => void loadAll(user)}
                    className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {/* INVENTORY TAB */}
            {tab === "inventory" && (
              <section className="mt-6">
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

                  {visibleListings.length > 0 && (
                    <div className="ml-auto flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => void handleBulkStatus("active")}
                        className="rounded-full border border-foreground/20 bg-surface px-3 py-1 text-xs font-semibold hover:border-accent disabled:opacity-50 cursor-pointer"
                      >
                        Activate all
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => void handleBulkStatus("paused")}
                        className="rounded-full border border-foreground/20 bg-surface px-3 py-1 text-xs font-semibold hover:border-accent disabled:opacity-50 cursor-pointer"
                      >
                        Pause all
                      </button>
                    </div>
                  )}
                </div>

                {loadingData ? (
                  <div className="mt-6 h-40 animate-pulse rounded-3xl bg-surface" />
                ) : visibleListings.length === 0 ? (
                  <div className="mt-6 rounded-[2rem] border border-dashed border-foreground/22 bg-surface px-6 py-14 text-center">
                    <h2 className="text-xl font-bold">No items in your shop yet</h2>
                    <p className="mx-auto mt-2 max-w-md text-sm text-foreground/70">
                      Stock your shop with detailed product info, stock counts, origin,
                      ingredients, freshness window, and real photos.
                    </p>
                    <button
                      type="button"
                      onClick={startNewListing}
                      className="mt-6 rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
                    >
                      + Add your first item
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
                            {item.sku ? `SKU: ${item.sku}` : item.region}
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col p-5">
                          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                            {getCategoryLabel(item.category)}
                          </p>
                          <h3 className="mt-1 text-lg font-bold tracking-tight">{item.title}</h3>
                          <p className="mt-1 text-xs text-foreground/65">
                            {item.city}
                            {item.neighborhood ? ` · ${item.neighborhood}` : ""} ·{" "}
                            {formatFulfillmentLabel(item.fulfillment)}
                          </p>
                          {(item.origin || item.freshness_note) && (
                            <p className="mt-2 text-xs text-foreground/70">
                              {[item.origin && `Origin: ${item.origin}`, item.freshness_note]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}

                          {/* Price + quick stock controls */}
                          <div className="mt-4 flex items-center justify-between border-t border-foreground/12 pt-3">
                            <div>
                              <span className="text-lg font-bold">
                                {formatListingPrice(item.price, item.region)}
                              </span>
                              <span className="ml-1.5 text-xs text-foreground/60">{item.unit}</span>
                            </div>

                            <div className="inline-flex items-center gap-1.5 rounded-full border border-foreground/15 bg-background px-2 py-0.5 text-xs">
                              <button
                                type="button"
                                onClick={() => void handleQuickStock(item, -1)}
                                aria-label="Decrease stock"
                                className="h-6 w-6 rounded-full font-bold hover:bg-surface cursor-pointer"
                              >
                                −
                              </button>
                              <span className="min-w-[52px] text-center font-semibold">
                                {item.stock_qty} in stock
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleQuickStock(item, 1)}
                                aria-label="Increase stock"
                                className="h-6 w-6 rounded-full font-bold hover:bg-surface cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditListing(item)}
                              className="rounded-full border border-foreground/20 bg-background px-3 py-1 text-xs font-semibold hover:border-accent cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDuplicateListing(item)}
                              className="rounded-full border border-foreground/20 bg-background px-3 py-1 text-xs font-semibold hover:border-accent cursor-pointer"
                            >
                              Duplicate
                            </button>
                            {item.status !== "active" ? (
                              <button
                                type="button"
                                onClick={() => void handleQuickStatus(item, "active")}
                                className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
                              >
                                Publish
                              </button>
                            ) : (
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
                                Sold
                              </button>
                            )}

                            {confirmDeleteId === item.id ? (
                              <div className="ml-auto flex items-center gap-1.5">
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
                                  className="text-xs text-foreground/70 cursor-pointer"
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
            )}

            {/* DETAILED ADD / EDIT ITEM TAB */}
            {tab === "form" && (
              <section className="mt-6 grid gap-8 lg:grid-cols-12">
                <form
                  onSubmit={handleSubmit}
                  className="space-y-5 rounded-[2rem] border border-foreground/12 bg-surface p-6 sm:p-8 lg:col-span-7"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold">
                      {editingId ? "Edit shop item" : "Add detailed item to shop"}
                    </h2>
                    {editingId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setTab("inventory");
                        }}
                        className="text-xs font-semibold underline cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  {/* Photo upload */}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Item photo (JPEG, PNG, WebP · max 5 MB)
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
                        className="rounded-full border border-foreground/22 bg-background px-4 py-2 text-xs font-semibold hover:border-accent disabled:opacity-50 cursor-pointer"
                      >
                        {uploading ? "Uploading..." : form.image_url ? "Replace photo" : "Upload photo"}
                      </button>
                      {form.image_url && (
                        <button
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, image_url: null }))}
                          className="text-xs font-semibold underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label htmlFor="s-title" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Title *
                      </label>
                      <input
                        id="s-title"
                        required
                        value={form.title}
                        onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                        placeholder="e.g. Fresh 100% Teff Injera"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="s-sku" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        SKU / Code
                      </label>
                      <input
                        id="s-sku"
                        value={form.sku}
                        onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value }))}
                        placeholder="INJ-01"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 font-mono text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="s-cat" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Category
                      </label>
                      <select
                        id="s-cat"
                        value={form.category}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, category: e.target.value as ListingCategory }))
                        }
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      >
                        {CATEGORY_OPTIONS.map((c) => (
                          <option key={c.slug} value={c.slug}>{c.label}</option>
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
                            className={`rounded-2xl border px-3 py-2.5 text-xs font-semibold cursor-pointer ${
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

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label htmlFor="s-price" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Price ({form.region === "UK" ? "£" : "₩"}) *
                      </label>
                      <input
                        id="s-price"
                        type="number"
                        required
                        min="1"
                        step={form.region === "UK" ? "0.5" : "500"}
                        value={priceInput}
                        onChange={(e) => setPriceInput(e.target.value)}
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="s-unit" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Unit / Weight *
                      </label>
                      <input
                        id="s-unit"
                        required
                        value={form.unit}
                        onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
                        placeholder="pack of 10 / 500g"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="s-stock" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Stock Qty *
                      </label>
                      <input
                        id="s-stock"
                        type="number"
                        required
                        min="0"
                        step="1"
                        value={stockInput}
                        onChange={(e) => setStockInput(e.target.value)}
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="s-max-per-buyer" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Max per buyer (1–100)
                      </label>
                      <input
                        id="s-max-per-buyer"
                        type="number"
                        required
                        min="1"
                        max="100"
                        step="1"
                        value={maxPerBuyerInput}
                        onChange={(e) => setMaxPerBuyerInput(e.target.value)}
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                    <p className="self-end pb-2.5 text-xs text-foreground/60">
                      Caps how many units one buyer can hold across active orders (default 50).
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="s-collection" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Holiday collection
                      </label>
                      <select
                        id="s-collection"
                        value={form.collection_slug ?? ""}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            collection_slug: (e.target.value || null) as HolidaySlug | null,
                          }))
                        }
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      >
                        <option value="">None</option>
                        {HOLIDAY_COLLECTIONS.map((h) => (
                          <option key={h.slug} value={h.slug}>
                            {h.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="s-order-by" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Order-by date (optional)
                      </label>
                      <input
                        id="s-order-by"
                        type="text"
                        value={form.order_by_date ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, order_by_date: e.target.value }))}
                        placeholder="e.g., Apr 20"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  {editingId && user && (
                    <div className="rounded-2xl border border-foreground/12 bg-background p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-foreground/70">
                          Extra photos ({extraPhotos.length}/5)
                        </p>
                        <input
                          ref={extraFileRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            setExtraPhotoMsg("");
                            void compressImageFile(f).then(async (comp) => {
                              const up = await uploadListingImage(user.id, comp);
                              if (!up.ok) {
                                setExtraPhotoMsg(up.error);
                                return;
                              }
                              const saved = await addListingPhoto(
                                editingId,
                                user.id,
                                up.url,
                                extraPhotos.length
                              );
                              if (!saved.ok) setExtraPhotoMsg(saved.error);
                              else setExtraPhotos((prev) => [...prev, saved.photo]);
                            });
                            if (extraFileRef.current) extraFileRef.current.value = "";
                          }}
                        />
                        <button
                          type="button"
                          disabled={extraPhotos.length >= 5}
                          onClick={() => extraFileRef.current?.click()}
                          className="rounded-full border border-foreground/20 bg-surface px-3 py-1 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          + Add photo
                        </button>
                      </div>
                      {extraPhotoMsg && (
                        <p className="text-xs font-semibold text-accent">{extraPhotoMsg}</p>
                      )}
                      {extraPhotos.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {extraPhotos.map((ph) => (
                            <div key={ph.id} className="relative h-16 w-20 overflow-hidden rounded-xl border border-foreground/15">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={ph.url} alt="" className="h-full w-full object-cover" />
                              <button
                                type="button"
                                aria-label="Remove photo"
                                onClick={() =>
                                  void deleteListingPhoto(ph.id).then((r) => {
                                    if (!r.ok) setExtraPhotoMsg(r.error);
                                    else setExtraPhotos((prev) => prev.filter((x) => x.id !== ph.id));
                                  })
                                }
                                className="absolute right-1 top-1 h-5 w-5 rounded-full bg-black/70 text-[10px] text-white cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="s-city" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        City *
                      </label>
                      <input
                        id="s-city"
                        required
                        value={form.city}
                        onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="s-nb" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Neighborhood
                      </label>
                      <input
                        id="s-nb"
                        value={form.neighborhood}
                        onChange={(e) => setForm((p) => ({ ...p, neighborhood: e.target.value }))}
                        placeholder="Peckham / Itaewon"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="s-origin" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Origin
                      </label>
                      <input
                        id="s-origin"
                        value={form.origin}
                        onChange={(e) => setForm((p) => ({ ...p, origin: e.target.value }))}
                        placeholder="e.g. Debre Zeit / Yirgacheffe"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="s-fresh" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Freshness / Expiry note
                      </label>
                      <input
                        id="s-fresh"
                        value={form.freshness_note}
                        onChange={(e) => setForm((p) => ({ ...p, freshness_note: e.target.value }))}
                        placeholder="Best within 4 days chilled"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="s-ing" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Ingredients / Care details
                    </label>
                    <input
                      id="s-ing"
                      value={form.ingredients}
                      onChange={(e) => setForm((p) => ({ ...p, ingredients: e.target.value }))}
                      placeholder="100% brown & white teff, water (no preservatives)"
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="s-ful" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Handover
                      </label>
                      <select
                        id="s-ful"
                        value={form.fulfillment}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, fulfillment: e.target.value as ListingFulfillment }))
                        }
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      >
                        <option value="both">Pickup &amp; Delivery</option>
                        <option value="pickup">Pickup only</option>
                        <option value="delivery">Delivery only</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="s-sch" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Batch / Schedule
                      </label>
                      <input
                        id="s-sch"
                        value={form.schedule}
                        onChange={(e) => setForm((p) => ({ ...p, schedule: e.target.value }))}
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="s-app" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Contact app
                      </label>
                      <select
                        id="s-app"
                        value={form.contact_app}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, contact_app: e.target.value as ListingContactApp }))
                        }
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      >
                        <option value="WhatsApp">WhatsApp</option>
                        <option value="Telegram">Telegram</option>
                        <option value="KakaoTalk">KakaoTalk</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="s-handle" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Phone / handle
                      </label>
                      <input
                        id="s-handle"
                        value={form.contact_handle}
                        onChange={(e) => setForm((p) => ({ ...p, contact_handle: e.target.value }))}
                        placeholder="@handle"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="s-desc" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Description
                    </label>
                    <textarea
                      id="s-desc"
                      rows={3}
                      value={form.description}
                      onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(["active", "draft", "paused", "sold"] as ListingStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, status: st }))}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          form.status === st
                            ? "bg-foreground text-background"
                            : "border border-foreground/15 bg-background text-foreground/75"
                        }`}
                      >
                        {STATUS_META[st].label}
                      </button>
                    ))}
                  </div>

                  {formError && (
                    <p className="rounded-2xl border border-accent/40 bg-accent/12 px-4 py-2.5 text-xs font-semibold">
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={saving || uploading}
                    className="w-full rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? "Saving..." : editingId ? "Save changes" : "Save item to shop"}
                  </button>
                </form>

                {/* Live preview */}
                <aside className="lg:col-span-5">
                  <div className="sticky top-24">
                    <p className="text-xs font-semibold uppercase tracking-wider text-foreground/60">
                      Buyer preview
                    </p>
                    <article className="mt-3 overflow-hidden rounded-3xl border border-foreground/12 bg-surface">
                      <div className="relative aspect-[4/3] overflow-hidden bg-background">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={previewImage} alt="Preview" className="h-full w-full object-cover" />
                        <span className="absolute left-4 top-4 rounded-full bg-[#FBF8F3]/92 px-3 py-1 font-mono text-[11px] font-bold text-[#231914]">
                          {form.region} · {form.city || "City"}
                        </span>
                        <span className="absolute right-4 top-4 rounded-full bg-[#14100E]/75 px-3 py-1 text-[11px] font-semibold text-[#F5EFE6]">
                          {Number(stockInput) > 0 ? `${stockInput} in stock` : "Out of stock"}
                        </span>
                      </div>
                      <div className="p-5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                          {getCategoryLabel(form.category)}
                        </p>
                        <h3 className="mt-1 text-lg font-bold">
                          {form.title.trim() || "Your item title"}
                        </h3>
                        {form.ingredients && (
                          <p className="mt-1.5 text-xs text-foreground/70">{form.ingredients}</p>
                        )}
                        <div className="mt-4 flex items-end justify-between border-t border-foreground/12 pt-3">
                          <div>
                            <p className="text-xl font-bold">
                              {formatListingPrice(previewPrice, form.region)}
                            </p>
                            <p className="text-xs text-foreground/60">{form.unit || "each"}</p>
                          </div>
                          <span className="text-xs font-medium text-foreground/70">
                            {shopForm.shop_name || user.name}
                          </span>
                        </div>
                      </div>
                    </article>
                  </div>
                </aside>
              </section>
            )}

            {/* ORDERS TAB */}
            {tab === "orders" && (
              <section className="mt-6 space-y-4">
                {orders.length === 0 ? (
                  <div className="rounded-[2rem] border border-dashed border-foreground/22 bg-surface p-12 text-center">
                    <h2 className="text-lg font-bold">No orders yet</h2>
                    <p className="mt-2 text-sm text-foreground/70">
                      When buyers check out items from your shop, orders appear right here.
                    </p>
                  </div>
                ) : (
                  orders.map((order) => (
                    <article
                      key={order.id}
                      className="rounded-3xl border border-foreground/12 bg-surface p-6"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-foreground/12 pb-4">
                        <div>
                          <p className="text-sm font-bold">
                            Order from {order.buyer_name}
                          </p>
                          <p className="mt-0.5 text-xs text-foreground/65">
                            {new Date(order.created_at).toLocaleString()} ·{" "}
                            {order.fulfillment === "pickup" ? "Local pickup" : "Delivery"} ·{" "}
                            {PAYMENT_METHOD_META[order.payment_method].label} (
                            {order.payment_status})
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-ink">
                            {ORDER_STATUS_META[order.status]}
                          </span>
                          <span className="text-lg font-bold">
                            {formatListingPrice(order.total, order.region)}
                          </span>
                        </div>
                      </div>

                      <ul className="mt-3 space-y-1.5 text-sm">
                        {order.items.map((line) => (
                          <li key={line.id} className="flex justify-between">
                            <span>
                              {line.quantity}× {line.title}{" "}
                              <span className="text-xs text-foreground/60">({line.unit})</span>
                            </span>
                            <span className="font-semibold">
                              {formatListingPrice(line.unit_price * line.quantity, order.region)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {(order.delivery_address || order.note) && (
                        <div className="mt-3 rounded-2xl bg-background p-3 text-xs text-foreground/75">
                          {order.delivery_address && <p><strong>Location:</strong> {order.delivery_address}</p>}
                          {order.note && <p className="mt-1"><strong>Note:</strong> {order.note}</p>}
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap gap-2">
                        {order.status === "pending" && (
                          <button
                            type="button"
                            onClick={() => void handleOrderUpdate(order, "confirmed")}
                            className="rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink cursor-pointer"
                          >
                            Confirm order
                          </button>
                        )}
                        {order.status === "confirmed" && (
                          <button
                            type="button"
                            onClick={() => void handleOrderUpdate(order, "ready")}
                            className="rounded-full border border-foreground/20 bg-background px-4 py-1.5 text-xs font-semibold hover:border-accent cursor-pointer"
                          >
                            Mark ready
                          </button>
                        )}
                        {order.status === "ready" && (
                          <button
                            type="button"
                            onClick={() => void handleOrderUpdate(order, "completed", true)}
                            className="rounded-full bg-foreground px-4 py-1.5 text-xs font-semibold text-background cursor-pointer"
                          >
                            Complete &amp; mark paid
                          </button>
                        )}
                        {(order.status === "pending" || order.status === "confirmed") && (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelOrder(order)}
                            className="rounded-full px-3 py-1.5 text-xs font-semibold text-foreground/60 hover:text-foreground cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </section>
            )}

            {/* SHOP PROFILE TAB */}
            {tab === "shop" && (
              <form
                onSubmit={handleSaveShop}
                className="mt-6 max-w-2xl space-y-5 rounded-[2rem] border border-foreground/12 bg-surface p-6 sm:p-8"
              >
                <h2 className="text-xl font-bold">Public shop profile</h2>
                <p className="text-sm text-foreground/70">
                  Buyers see this when they browse your shop alone.
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sh-name" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Shop name *
                    </label>
                    <input
                      id="sh-name"
                      required
                      value={shopForm.shop_name}
                      onChange={(e) => setShopForm((p) => ({ ...p, shop_name: e.target.value }))}
                      placeholder="e.g. Selam Kitchen"
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="sh-tag" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Tagline
                    </label>
                    <input
                      id="sh-tag"
                      value={shopForm.tagline}
                      onChange={(e) => setShopForm((p) => ({ ...p, tagline: e.target.value }))}
                      placeholder="Fresh Friday injera & spices"
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="sh-desc" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                    Shop story / about
                  </label>
                  <textarea
                    id="sh-desc"
                    rows={3}
                    value={shopForm.description}
                    onChange={(e) => setShopForm((p) => ({ ...p, description: e.target.value }))}
                    className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="sh-reg" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Region
                    </label>
                    <select
                      id="sh-reg"
                      value={shopForm.region}
                      onChange={(e) =>
                        setShopForm((p) => ({ ...p, region: e.target.value as ListingRegion }))
                      }
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    >
                      <option value="UK">UK (£)</option>
                      <option value="KR">Korea (₩)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="sh-city" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      City
                    </label>
                    <input
                      id="sh-city"
                      value={shopForm.city}
                      onChange={(e) => setShopForm((p) => ({ ...p, city: e.target.value }))}
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="sh-nb" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Neighborhood
                    </label>
                    <input
                      id="sh-nb"
                      value={shopForm.neighborhood}
                      onChange={(e) => setShopForm((p) => ({ ...p, neighborhood: e.target.value }))}
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sh-hrs" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Opening / baking hours
                    </label>
                    <input
                      id="sh-hrs"
                      value={shopForm.opening_hours}
                      onChange={(e) => setShopForm((p) => ({ ...p, opening_hours: e.target.value }))}
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="sh-app" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Preferred chat app
                    </label>
                    <select
                      id="sh-app"
                      value={shopForm.contact_app}
                      onChange={(e) =>
                        setShopForm((p) => ({
                          ...p,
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
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sh-pick" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Pickup policy
                    </label>
                    <input
                      id="sh-pick"
                      value={shopForm.pickup_note}
                      onChange={(e) => setShopForm((p) => ({ ...p, pickup_note: e.target.value }))}
                      placeholder="Station exit pickup on Saturdays"
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="sh-del" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Delivery policy
                    </label>
                    <input
                      id="sh-del"
                      value={shopForm.delivery_note}
                      onChange={(e) => setShopForm((p) => ({ ...p, delivery_note: e.target.value }))}
                      placeholder="Royal Mail / CJ parcel nationwide"
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="sh-handle" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                    Contact handle / phone
                  </label>
                  <input
                    id="sh-handle"
                    value={shopForm.contact_handle}
                    onChange={(e) => setShopForm((p) => ({ ...p, contact_handle: e.target.value }))}
                    placeholder="@myshop"
                    className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingShop}
                  className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {savingShop ? "Saving..." : "Save shop profile"}
                </button>
              </form>
            )}
          </>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(confirmCancelOrder)}
        title="Cancel this order?"
        message={
          confirmCancelOrder
            ? `This will cancel the order from ${confirmCancelOrder.buyer_name} and return its reserved stock to your shop.`
            : ""
        }
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        destructive
        onCancel={() => setConfirmCancelOrder(null)}
        onConfirm={() => {
          const target = confirmCancelOrder;
          setConfirmCancelOrder(null);
          if (target) void handleOrderUpdate(target, "cancelled");
        }}
      />
    </div>
  );
}
