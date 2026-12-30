import { assetPath } from "./asset.ts";
import { getSupabaseClient } from "./supabase.ts";

export type ListingCategory = "food-spices" | "traditional-goods" | "mix";
export type ListingRegion = "UK" | "KR";
export type ListingFulfillment = "pickup" | "delivery" | "both";
export type ListingContactApp = "WhatsApp" | "Telegram" | "KakaoTalk";
export type ListingStatus = "draft" | "active" | "paused" | "sold";

export interface ListingRecord {
  id: string;
  seller_id: string;
  seller_name: string;
  title: string;
  description: string;
  category: ListingCategory;
  region: ListingRegion;
  city: string;
  neighborhood: string;
  price: number;
  unit: string;
  stock_qty: number;
  max_per_buyer: number;
  sku: string;
  origin: string;
  ingredients: string;
  freshness_note: string;
  fulfillment: ListingFulfillment;
  schedule: string;
  contact_app: ListingContactApp;
  contact_handle: string;
  image_url: string | null;
  status: ListingStatus;
  collection_slug?: "enkutatash" | "genna" | "timkat" | "fasika" | null;
  order_by_date?: string;
  is_hidden?: boolean;
  hidden_reason?: string;
  created_at: string;
  updated_at: string;
}

export interface ListingFormInput {
  title: string;
  description: string;
  category: ListingCategory;
  region: ListingRegion;
  city: string;
  neighborhood: string;
  price: number;
  unit: string;
  stock_qty: number;
  max_per_buyer: number;
  sku: string;
  origin: string;
  ingredients: string;
  freshness_note: string;
  fulfillment: ListingFulfillment;
  schedule: string;
  contact_app: ListingContactApp;
  contact_handle: string;
  image_url: string | null;
  status: ListingStatus;
  collection_slug?: "enkutatash" | "genna" | "timkat" | "fasika" | null;
  order_by_date?: string;
}

export const CATEGORY_OPTIONS: {
  slug: ListingCategory;
  label: string;
  note: string;
  fallbackImage: string;
}[] = [
  {
    slug: "food-spices",
    label: "Food & Spices",
    note: "Fresh injera, berbere, shiro & coffee",
    fallbackImage: "/images/cat-food-spices.jpg",
  },
  {
    slug: "traditional-goods",
    label: "Traditional Goods",
    note: "Jebena sets, mesob, netela & kemis",
    fallbackImage: "/images/cat-traditional.jpg",
  },
  {
    slug: "mix",
    label: "Mix & Gift Boxes",
    note: "Curated bundles, coffee & kolo",
    fallbackImage: "/images/cat-mix.jpg",
  },
];

export const REGION_OPTIONS: {
  code: ListingRegion;
  label: string;
  currency: string;
  symbol: "£" | "₩";
  defaultCity: string;
  defaultContact: ListingContactApp;
}[] = [
  {
    code: "UK",
    label: "United Kingdom (£)",
    currency: "GBP",
    symbol: "£",
    defaultCity: "London",
    defaultContact: "WhatsApp",
  },
  {
    code: "KR",
    label: "South Korea (₩)",
    currency: "KRW",
    symbol: "₩",
    defaultCity: "Seoul",
    defaultContact: "KakaoTalk",
  },
];

export const STATUS_META: Record<
  ListingStatus,
  { label: string; description: string }
> = {
  active: { label: "Active", description: "Visible in Shop & Home" },
  draft: { label: "Draft", description: "Saved privately for later" },
  paused: { label: "Paused", description: "Hidden while out of stock" },
  sold: { label: "Sold", description: "Marked finished / sold out" },
};

export function getCategoryLabel(slug: ListingCategory): string {
  return CATEGORY_OPTIONS.find((c) => c.slug === slug)?.label ?? slug;
}

export function getCategoryFallbackImage(slug: ListingCategory): string {
  const path =
    CATEGORY_OPTIONS.find((c) => c.slug === slug)?.fallbackImage ??
    "/images/cat-food-spices.jpg";
  return assetPath(path);
}

export function formatListingPrice(amount: number, region: ListingRegion): string {
  return new Intl.NumberFormat(region === "UK" ? "en-GB" : "ko-KR", {
    style: "currency",
    currency: region === "UK" ? "GBP" : "KRW",
    maximumFractionDigits: region === "KR" ? 0 : 2,
    minimumFractionDigits: region === "UK" && !Number.isInteger(amount) ? 2 : 0,
  }).format(amount);
}

export function formatFulfillmentLabel(mode: ListingFulfillment): string {
  if (mode === "pickup") return "Pickup only";
  if (mode === "delivery") return "Delivery only";
  return "Pickup & Delivery";
}

/**
 * Returns the handover options supported by EVERY item in a seller's cart group.
 * Empty array means the group contains incompatible items (e.g. pickup-only + delivery-only).
 */
export function getAllowedHandoverOptions(
  modes: ListingFulfillment[]
): ("pickup" | "delivery")[] {
  if (modes.length === 0) return ["pickup", "delivery"];
  const canPickup = modes.every((m) => m === "pickup" || m === "both");
  const canDelivery = modes.every((m) => m === "delivery" || m === "both");
  const options: ("pickup" | "delivery")[] = [];
  if (canPickup) options.push("pickup");
  if (canDelivery) options.push("delivery");
  return options;
}

export function validateListingInput(input: ListingFormInput): string | null {
  if (input.title.trim().length < 2) {
    return "Please enter an item title (at least 2 characters).";
  }
  if (input.title.trim().length > 120) {
    return "Item title must be 120 characters or fewer.";
  }
  if (input.city.trim().length < 2) {
    return "Please enter a city (e.g., London or Seoul).";
  }
  if (!Number.isFinite(input.price) || input.price <= 0) {
    return "Please enter a price greater than 0.";
  }
  if (!Number.isInteger(input.stock_qty) || input.stock_qty < 0) {
    return "Stock quantity must be 0 or a positive whole number.";
  }
  if (!Number.isInteger(input.max_per_buyer) || input.max_per_buyer < 1 || input.max_per_buyer > 100) {
    return "Max per buyer must be a whole number between 1 and 100.";
  }
  if (input.unit.trim().length < 1) {
    return "Please specify a unit (e.g., pack of 10, 500g, each).";
  }
  if (input.description.length > 2000) {
    return "Description must be 2000 characters or fewer.";
  }
  return null;
}

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return "Please upload a JPEG, PNG, or WebP image.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Image must be 5 MB or smaller.";
  }
  return null;
}

function normalizeRow(row: Record<string, unknown>): ListingRecord {
  return {
    ...(row as unknown as ListingRecord),
    price: Number(row.price ?? 0),
    stock_qty: Number(row.stock_qty ?? 0),
    max_per_buyer: Number.isFinite(Number(row.max_per_buyer))
      ? Math.max(1, Math.min(100, Math.floor(Number(row.max_per_buyer))))
      : 50,
    sku: String(row.sku ?? ""),
    origin: String(row.origin ?? ""),
    ingredients: String(row.ingredients ?? ""),
    freshness_note: String(row.freshness_note ?? ""),
    collection_slug:
      row.collection_slug === "enkutatash" ||
      row.collection_slug === "genna" ||
      row.collection_slug === "timkat" ||
      row.collection_slug === "fasika"
        ? row.collection_slug
        : null,
    order_by_date: String(row.order_by_date ?? ""),
  };
}

export async function uploadListingImage(
  userId: string,
  file: File
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const validation = validateImageFile(file);
  if (validation) return { ok: false, error: validation };

  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const ext =
    file.type === "image/png"
      ? "png"
      : file.type === "image/webp"
        ? "webp"
        : "jpg";
  const fileName = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await client.storage
    .from("listing-images")
    .upload(fileName, file, {
      contentType: file.type,
      upsert: false,
    });

  if (error) return { ok: false, error: error.message };

  const { data } = client.storage.from("listing-images").getPublicUrl(fileName);
  return { ok: true, url: data.publicUrl };
}

export async function fetchActiveListings(): Promise<
  { ok: true; listings: ListingRecord[] } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("listings")
    .select("*")
    .eq("status", "active")
    .order("created_at", { ascending: false });

  if (error) return { ok: false, error: error.message };
  return {
    ok: true,
    listings: ((data ?? []) as Record<string, unknown>[]).map(normalizeRow),
  };
}

export async function fetchListingById(
  id: string
): Promise<{ ok: true; listing: ListingRecord | null } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("listings")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  return {
    ok: true,
    listing: data ? normalizeRow(data as Record<string, unknown>) : null,
  };
}

export async function fetchMyListings(
  sellerId: string
): Promise<{ ok: true; listings: ListingRecord[] } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("listings")
    .select("*")
    .eq("seller_id", sellerId)
    .order("created_at", { ascending: false });

  if (error) return { ok: false, error: error.message };
  return {
    ok: true,
    listings: ((data ?? []) as Record<string, unknown>[]).map(normalizeRow),
  };
}

export async function createListing(
  sellerId: string,
  input: ListingFormInput
): Promise<{ ok: true; listing: ListingRecord } | { ok: false; error: string }> {
  const validation = validateListingInput(input);
  if (validation) return { ok: false, error: validation };

  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("listings")
    .insert({
      seller_id: sellerId,
      title: input.title.trim(),
      description: input.description.trim(),
      category: input.category,
      region: input.region,
      city: input.city.trim(),
      neighborhood: input.neighborhood.trim(),
      price: input.price,
      unit: input.unit.trim(),
      stock_qty: input.stock_qty,
      max_per_buyer: input.max_per_buyer,
      sku: input.sku.trim(),
      origin: input.origin.trim(),
      ingredients: input.ingredients.trim(),
      freshness_note: input.freshness_note.trim(),
      fulfillment: input.fulfillment,
      schedule: input.schedule.trim(),
      contact_app: input.contact_app,
      contact_handle: input.contact_handle.trim(),
      image_url: input.image_url,
      status: input.status,
      ...(input.collection_slug !== undefined ? { collection_slug: input.collection_slug || null } : {}),
      ...(input.order_by_date !== undefined ? { order_by_date: input.order_by_date.trim() } : {}),
    })
    .select("*")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Could not save listing." };
  }
  return { ok: true, listing: normalizeRow(data as Record<string, unknown>) };
}

export async function updateListing(
  id: string,
  input: Partial<ListingFormInput>
): Promise<{ ok: true; listing: ListingRecord } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const patch: Record<string, unknown> = {};
  if (input.title !== undefined) patch.title = input.title.trim();
  if (input.description !== undefined) patch.description = input.description.trim();
  if (input.category !== undefined) patch.category = input.category;
  if (input.region !== undefined) patch.region = input.region;
  if (input.city !== undefined) patch.city = input.city.trim();
  if (input.neighborhood !== undefined) patch.neighborhood = input.neighborhood.trim();
  if (input.price !== undefined) patch.price = input.price;
  if (input.unit !== undefined) patch.unit = input.unit.trim();
  if (input.stock_qty !== undefined) patch.stock_qty = Math.max(0, Math.floor(input.stock_qty));
  if (input.max_per_buyer !== undefined) {
    patch.max_per_buyer = Math.max(1, Math.min(100, Math.floor(input.max_per_buyer)));
  }
  if (input.sku !== undefined) patch.sku = input.sku.trim();
  if (input.origin !== undefined) patch.origin = input.origin.trim();
  if (input.ingredients !== undefined) patch.ingredients = input.ingredients.trim();
  if (input.freshness_note !== undefined) patch.freshness_note = input.freshness_note.trim();
  if (input.fulfillment !== undefined) patch.fulfillment = input.fulfillment;
  if (input.schedule !== undefined) patch.schedule = input.schedule.trim();
  if (input.contact_app !== undefined) patch.contact_app = input.contact_app;
  if (input.contact_handle !== undefined) patch.contact_handle = input.contact_handle.trim();
  if (input.image_url !== undefined) patch.image_url = input.image_url;
  if (input.status !== undefined) patch.status = input.status;
  if (input.collection_slug !== undefined) patch.collection_slug = input.collection_slug || null;
  if (input.order_by_date !== undefined) patch.order_by_date = input.order_by_date.trim();

  const { data, error } = await client
    .from("listings")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Could not update listing." };
  }
  return { ok: true, listing: normalizeRow(data as Record<string, unknown>) };
}

export async function deleteListing(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { error } = await client.from("listings").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
