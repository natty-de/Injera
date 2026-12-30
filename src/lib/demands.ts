import type {
  ListingCategory,
  ListingContactApp,
  ListingFulfillment,
  ListingRegion,
} from "./listings.ts";
import { getSupabaseClient } from "./supabase.ts";

export type DemandStatus = "open" | "fulfilled" | "closed";
export type OfferStatus = "pending" | "accepted" | "declined";

export interface DemandRecord {
  id: string;
  buyer_id: string;
  buyer_name: string;
  title: string;
  description: string;
  category: ListingCategory;
  region: ListingRegion;
  city: string;
  quantity_note: string;
  budget: number | null;
  needed_by: string;
  fulfillment: ListingFulfillment;
  status: DemandStatus;
  is_hidden?: boolean;
  hidden_reason?: string;
  created_at: string;
  updated_at: string;
}

export interface DemandFormInput {
  title: string;
  description: string;
  category: ListingCategory;
  region: ListingRegion;
  city: string;
  quantity_note: string;
  budget: number | null;
  needed_by: string;
  fulfillment: ListingFulfillment;
}

export interface DemandOfferRecord {
  id: string;
  demand_id: string;
  seller_id: string;
  seller_name: string;
  price: number;
  region: ListingRegion;
  message: string;
  ready_note: string;
  contact_app: ListingContactApp;
  contact_handle: string;
  status: OfferStatus;
  created_at: string;
  updated_at: string;
}

export interface OfferFormInput {
  demand_id: string;
  price: number;
  region: ListingRegion;
  message: string;
  ready_note: string;
  contact_app: ListingContactApp;
  contact_handle: string;
}

export async function fetchDemands(): Promise<
  { ok: true; demands: DemandRecord[] } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("demands")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return { ok: false, error: error.message };
  return {
    ok: true,
    demands: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      ...(row as unknown as DemandRecord),
      budget: row.budget === null || row.budget === undefined ? null : Number(row.budget),
    })),
  };
}

export async function createDemand(
  buyerId: string,
  input: DemandFormInput
): Promise<{ ok: true; demand: DemandRecord } | { ok: false; error: string }> {
  if (input.title.trim().length < 2) {
    return { ok: false, error: "Please enter what you need (at least 2 characters)." };
  }
  if (input.city.trim().length < 2) {
    return { ok: false, error: "Please enter your city." };
  }

  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("demands")
    .insert({
      buyer_id: buyerId,
      title: input.title.trim(),
      description: input.description.trim(),
      category: input.category,
      region: input.region,
      city: input.city.trim(),
      quantity_note: input.quantity_note.trim() || "1",
      budget: input.budget && input.budget > 0 ? input.budget : null,
      needed_by: input.needed_by.trim(),
      fulfillment: input.fulfillment,
    })
    .select("*")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Could not post demand." };
  }
  const row = data as Record<string, unknown>;
  return {
    ok: true,
    demand: {
      ...(row as unknown as DemandRecord),
      budget: row.budget === null || row.budget === undefined ? null : Number(row.budget),
    },
  };
}

export async function updateDemandStatus(
  id: string,
  status: DemandStatus
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { error } = await client.from("demands").update({ status }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function deleteDemand(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { error } = await client.from("demands").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function fetchDemandOffers(): Promise<
  { ok: true; offers: DemandOfferRecord[] } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("demand_offers")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return { ok: false, error: error.message };
  return {
    ok: true,
    offers: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      ...(row as unknown as DemandOfferRecord),
      price: Number(row.price ?? 0),
    })),
  };
}

export async function createDemandOffer(
  sellerId: string,
  input: OfferFormInput
): Promise<{ ok: true; offer: DemandOfferRecord } | { ok: false; error: string }> {
  if (!Number.isFinite(input.price) || input.price <= 0) {
    return { ok: false, error: "Please enter a valid offer price greater than 0." };
  }

  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("demand_offers")
    .insert({
      demand_id: input.demand_id,
      seller_id: sellerId,
      price: input.price,
      region: input.region,
      message: input.message.trim(),
      ready_note: input.ready_note.trim(),
      contact_app: input.contact_app,
      contact_handle: input.contact_handle.trim(),
    })
    .select("*")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Could not send offer." };
  }
  const row = data as Record<string, unknown>;
  return {
    ok: true,
    offer: { ...(row as unknown as DemandOfferRecord), price: Number(row.price ?? 0) },
  };
}

export async function acceptOffer(
  offerId: string
): Promise<{ ok: true; offer: DemandOfferRecord } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client.rpc("accept_offer", {
    p_offer_id: offerId,
  });
  if (error || !data) {
    return { ok: false, error: error?.message ?? "Could not accept offer." };
  }
  const row = data as Record<string, unknown>;
  return {
    ok: true,
    offer: { ...(row as unknown as DemandOfferRecord), price: Number(row.price ?? 0) },
  };
}

export async function declineOffer(
  offerId: string
): Promise<{ ok: true; offer: DemandOfferRecord } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client.rpc("decline_offer", {
    p_offer_id: offerId,
  });
  if (error || !data) {
    return { ok: false, error: error?.message ?? "Could not decline offer." };
  }
  const row = data as Record<string, unknown>;
  return {
    ok: true,
    offer: { ...(row as unknown as DemandOfferRecord), price: Number(row.price ?? 0) },
  };
}

export async function deleteOffer(
  offerId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { error } = await client.from("demand_offers").delete().eq("id", offerId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
