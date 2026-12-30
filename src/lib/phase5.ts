import { getSupabaseClient } from "./supabase.ts";
import { isMissingPhase4Schema } from "./phase4.ts";

export const PHASE5_MIGRATION_FILE =
  "supabase/migrations/20261230040000_phase5_trust_notifications.sql";

export function friendlyPhase5Error(errorMessage: string): string {
  if (isMissingPhase4Schema(errorMessage)) {
    return `This feature requires applying the Phase 5 database migration (${PHASE5_MIGRATION_FILE}) in Supabase.`;
  }
  return errorMessage;
}

export interface ReviewRecord {
  id: string;
  order_id: string;
  buyer_id: string;
  seller_id: string;
  rating: number;
  comment: string;
  seller_reply: string;
  seller_replied_at: string | null;
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string;
  link: string;
  is_read: boolean;
  created_at: string;
}

export async function fetchSellerReviews(
  sellerId: string
): Promise<{ ok: true; reviews: ReviewRecord[] } | { ok: false; missing: boolean; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, missing: false, error: "Supabase is not configured." };
  const { data, error } = await client
    .from("reviews")
    .select("*")
    .eq("seller_id", sellerId)
    .order("created_at", { ascending: false });
  if (error) {
    return {
      ok: false,
      missing: isMissingPhase4Schema(error.message),
      error: friendlyPhase5Error(error.message),
    };
  }
  return { ok: true, reviews: (data ?? []) as ReviewRecord[] };
}

export async function submitOrderReview(
  orderId: string,
  rating: number,
  comment: string
): Promise<{ ok: true; review: ReviewRecord } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client.rpc("submit_order_review", {
    p_order_id: orderId,
    p_rating: rating,
    p_comment: comment,
  });
  if (error || !data) {
    return { ok: false, error: friendlyPhase5Error(error?.message ?? "Could not submit review.") };
  }
  return { ok: true, review: data as ReviewRecord };
}

export async function replyToReview(
  reviewId: string,
  reply: string
): Promise<{ ok: true; review: ReviewRecord } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client.rpc("reply_to_review", {
    p_review_id: reviewId,
    p_reply: reply,
  });
  if (error || !data) {
    return { ok: false, error: friendlyPhase5Error(error?.message ?? "Could not post reply.") };
  }
  return { ok: true, review: data as ReviewRecord };
}

export async function fetchMyNotifications(): Promise<
  { ok: true; notifications: NotificationRecord[] } | { ok: false; missing: boolean; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, missing: false, error: "Supabase is not configured." };
  const { data, error } = await client
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) {
    return {
      ok: false,
      missing: isMissingPhase4Schema(error.message),
      error: friendlyPhase5Error(error.message),
    };
  }
  return { ok: true, notifications: (data ?? []) as NotificationRecord[] };
}

export async function markNotificationRead(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id);
  if (error) return { ok: false, error: friendlyPhase5Error(error.message) };
  return { ok: true };
}

export async function submitReport(params: {
  reporterId: string;
  targetType: "listing" | "demand" | "shop";
  targetId: string;
  reason: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client.from("reports").insert({
    reporter_id: params.reporterId,
    target_type: params.targetType,
    target_id: params.targetId,
    reason: params.reason.trim(),
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
