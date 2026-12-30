import type { ListingContactApp, ListingRegion } from "./listings.ts";
import { getSupabaseClient } from "./supabase.ts";

export interface ShopRecord {
  owner_id: string;
  shop_name: string;
  tagline: string;
  description: string;
  region: ListingRegion;
  city: string;
  neighborhood: string;
  opening_hours: string;
  pickup_note: string;
  delivery_note: string;
  contact_app: ListingContactApp;
  contact_handle: string;
  is_verified?: boolean;
  verified_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type ShopFormInput = Omit<
  ShopRecord,
  "owner_id" | "is_verified" | "verified_at" | "created_at" | "updated_at"
>;

export async function fetchAllShops(): Promise<
  { ok: true; shops: ShopRecord[] } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("shops")
    .select("*")
    .order("shop_name", { ascending: true });

  if (error) return { ok: false, error: error.message };
  return { ok: true, shops: (data ?? []) as ShopRecord[] };
}

export async function fetchShopByOwnerId(
  ownerId: string
): Promise<{ ok: true; shop: ShopRecord | null } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("shops")
    .select("*")
    .eq("owner_id", ownerId)
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  return { ok: true, shop: data ? (data as ShopRecord) : null };
}

export async function fetchMyShop(ownerId: string): Promise<ShopRecord | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from("shops")
    .select("*")
    .eq("owner_id", ownerId)
    .maybeSingle();

  if (error || !data) return null;
  return data as ShopRecord;
}

export async function upsertMyShop(
  ownerId: string,
  input: ShopFormInput
): Promise<{ ok: true; shop: ShopRecord } | { ok: false; error: string }> {
  if (input.shop_name.trim().length < 2) {
    return { ok: false, error: "Please enter a shop name (at least 2 characters)." };
  }

  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const editableFields = {
    shop_name: input.shop_name.trim(),
    tagline: input.tagline.trim(),
    description: input.description.trim(),
    region: input.region,
    city: input.city.trim(),
    neighborhood: input.neighborhood.trim(),
    opening_hours: input.opening_hours.trim(),
    pickup_note: input.pickup_note.trim(),
    delivery_note: input.delivery_note.trim(),
    contact_app: input.contact_app,
    contact_handle: input.contact_handle.trim(),
  };

  // Separate insert vs update so update NEVER touches owner_id (which has no UPDATE grant).
  const { data: existing, error: checkError } = await client
    .from("shops")
    .select("owner_id")
    .eq("owner_id", ownerId)
    .maybeSingle();

  if (checkError) {
    return { ok: false, error: checkError.message };
  }

  const { data, error } = existing
    ? await client
        .from("shops")
        .update(editableFields)
        .eq("owner_id", ownerId)
        .select("*")
        .single()
    : await client
        .from("shops")
        .insert({
          owner_id: ownerId,
          ...editableFields,
        })
        .select("*")
        .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Could not save shop profile." };
  }
  return { ok: true, shop: data as ShopRecord };
}
