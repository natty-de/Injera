import { getSupabaseClient } from "./supabase.ts";
import { isMissingPhase4Schema } from "./phase4.ts";
import type { ListingRegion } from "./listings.ts";

export const PHASE6_MIGRATION_FILE =
  "supabase/migrations/20261230050000_phase6_preorders_storage.sql";

export const HOLIDAY_COLLECTIONS = [
  { slug: "enkutatash", label: "Enkutatash", note: "Ethiopian New Year bundles" },
  { slug: "genna", label: "Genna", note: "Christmas feasts & gifts" },
  { slug: "timkat", label: "Timkat", note: "Epiphany celebration packs" },
  { slug: "fasika", label: "Fasika", note: "Easter baking & doro wot spices" },
] as const;

export type HolidaySlug = (typeof HOLIDAY_COLLECTIONS)[number]["slug"];

export function friendlyPhase6Error(errorMessage: string): string {
  if (isMissingPhase4Schema(errorMessage)) {
    return `This feature requires applying the Phase 6 database migration (${PHASE6_MIGRATION_FILE}) in Supabase.`;
  }
  return errorMessage;
}

export interface PreorderBatchRecord {
  id: string;
  seller_id: string;
  title: string;
  bake_day: string;
  order_by_at: string;
  price: number;
  region: ListingRegion;
  unit: string;
  max_qty: number;
  reserved_qty: number;
  status: "open" | "closed";
  created_at: string;
}

export interface PreorderReservationRecord {
  id: string;
  batch_id: string;
  buyer_id: string;
  quantity: number;
  note: string;
  status: "reserved" | "cancelled";
  created_at: string;
}

export async function fetchOpenPreorderBatches(): Promise<
  { ok: true; batches: PreorderBatchRecord[] } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client
    .from("preorder_batches")
    .select("*")
    .order("order_by_at", { ascending: true });
  if (error) return { ok: false, error: friendlyPhase6Error(error.message) };
  return {
    ok: true,
    batches: ((data ?? []) as Record<string, unknown>[]).map((r) => ({
      ...(r as unknown as PreorderBatchRecord),
      price: Number(r.price ?? 0),
    })),
  };
}

export async function reservePreorder(
  batchId: string,
  quantity: number,
  note = ""
): Promise<{ ok: true; reservation: PreorderReservationRecord } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client.rpc("reserve_preorder", {
    p_batch_id: batchId,
    p_quantity: quantity,
    p_note: note,
  });
  if (error || !data) {
    return { ok: false, error: friendlyPhase6Error(error?.message ?? "Could not reserve batch.") };
  }
  return { ok: true, reservation: data as PreorderReservationRecord };
}

export async function cancelPreorder(
  reservationId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client.rpc("cancel_preorder", {
    p_reservation_id: reservationId,
  });
  if (error) return { ok: false, error: friendlyPhase6Error(error.message) };
  return { ok: true };
}

export async function createPreorderBatch(params: {
  sellerId: string;
  title: string;
  bakeDay: string;
  orderByAt: string;
  price: number;
  region: ListingRegion;
  unit: string;
  maxQty: number;
}): Promise<{ ok: true; batch: PreorderBatchRecord } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client
    .from("preorder_batches")
    .insert({
      seller_id: params.sellerId,
      title: params.title.trim(),
      bake_day: params.bakeDay.trim(),
      order_by_at: params.orderByAt,
      price: params.price,
      region: params.region,
      unit: params.unit.trim() || "pack of 10",
      max_qty: params.maxQty,
      status: "open",
    })
    .select("*")
    .single();
  if (error || !data) {
    return { ok: false, error: friendlyPhase6Error(error?.message ?? "Could not create batch.") };
  }
  const r = data as Record<string, unknown>;
  return {
    ok: true,
    batch: { ...(r as unknown as PreorderBatchRecord), price: Number(r.price ?? 0) },
  };
}

export async function fetchMyPreorderReservations(): Promise<
  { ok: true; reservations: PreorderReservationRecord[] } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client
    .from("preorder_reservations")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) return { ok: false, error: friendlyPhase6Error(error.message) };
  return { ok: true, reservations: (data ?? []) as PreorderReservationRecord[] };
}
