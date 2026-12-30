import { getSupabaseClient } from "./supabase.ts";
import type { ListingContactApp, ListingRegion } from "./listings.ts";

export const PHASE4_MIGRATION_FILE =
  "supabase/migrations/20261230030000_phase4_roles_and_admin.sql";

export function isMissingPhase4Schema(errorMessage: string): boolean {
  return /does not exist|schema cache|Could not find the (table|function)|42P01|42703|42883|PGRST202|PGRST204|PGRST205/i.test(
    errorMessage
  );
}

export function friendlyPhase4Error(errorMessage: string): string {
  if (isMissingPhase4Schema(errorMessage)) {
    return `This feature requires applying the Phase 4 database migration (${PHASE4_MIGRATION_FILE}) in Supabase.`;
  }
  return errorMessage;
}

export interface SellerApplicationRecord {
  id: string;
  user_id: string;
  shop_name: string;
  region: ListingRegion;
  city: string;
  contact_app: ListingContactApp;
  contact_handle: string;
  note: string;
  status: "pending" | "approved" | "rejected";
  admin_note: string;
  created_at: string;
}

export interface ReportRecord {
  id: string;
  reporter_id: string;
  target_type: "listing" | "demand" | "shop";
  target_id: string;
  reason: string;
  status: "open" | "resolved" | "dismissed";
  admin_note: string;
  created_at: string;
}

export interface AdminUserRow {
  id: string;
  full_name: string;
  role: "buyer" | "seller" | "admin";
  region: string;
  city: string;
  is_suspended: boolean;
  suspended_reason: string;
  created_at: string;
}

export interface AdminAuditRow {
  id: string;
  admin_id: string;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AdminCounts {
  users: number;
  buyers: number;
  sellers: number;
  suspended_users: number;
  active_listings: number;
  hidden_listings: number;
  orders: number;
  pending_orders: number;
  open_reports: number;
  pending_applications: number;
}

// ---------------------------------------------------------------------------
// Saved items & followed shops
// ---------------------------------------------------------------------------
export async function fetchSavedItemIds(
  userId: string
): Promise<{ ok: true; ids: string[] } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client
    .from("saved_items")
    .select("listing_id")
    .eq("user_id", userId);
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true, ids: (data ?? []).map((r) => String(r.listing_id)) };
}

export async function toggleSavedItem(
  userId: string,
  listingId: string,
  currentlySaved: boolean
): Promise<{ ok: true; saved: boolean } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  if (currentlySaved) {
    const { error } = await client
      .from("saved_items")
      .delete()
      .eq("user_id", userId)
      .eq("listing_id", listingId);
    if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
    return { ok: true, saved: false };
  }
  const { error } = await client
    .from("saved_items")
    .insert({ user_id: userId, listing_id: listingId });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true, saved: true };
}

export async function fetchFollowedShopIds(
  userId: string
): Promise<{ ok: true; ids: string[] } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client
    .from("followed_shops")
    .select("seller_id")
    .eq("user_id", userId);
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true, ids: (data ?? []).map((r) => String(r.seller_id)) };
}

export async function toggleFollowedShop(
  userId: string,
  sellerId: string,
  currentlyFollowed: boolean
): Promise<{ ok: true; followed: boolean } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  if (currentlyFollowed) {
    const { error } = await client
      .from("followed_shops")
      .delete()
      .eq("user_id", userId)
      .eq("seller_id", sellerId);
    if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
    return { ok: true, followed: false };
  }
  const { error } = await client
    .from("followed_shops")
    .insert({ user_id: userId, seller_id: sellerId });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true, followed: true };
}

// ---------------------------------------------------------------------------
// Seller applications
// ---------------------------------------------------------------------------
export async function fetchSellerApplications(): Promise<
  { ok: true; apps: SellerApplicationRecord[] } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client
    .from("seller_applications")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true, apps: (data ?? []) as SellerApplicationRecord[] };
}

export async function submitSellerApplication(
  userId: string,
  input: {
    shop_name: string;
    region: ListingRegion;
    city: string;
    contact_app: ListingContactApp;
    contact_handle: string;
    note: string;
  }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client.from("seller_applications").insert({
    user_id: userId,
    shop_name: input.shop_name.trim(),
    region: input.region,
    city: input.city.trim(),
    contact_app: input.contact_app,
    contact_handle: input.contact_handle.trim(),
    note: input.note.trim(),
  });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Admin RPC wrappers
// ---------------------------------------------------------------------------
export async function adminGetCounts(): Promise<
  { ok: true; counts: AdminCounts } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client.rpc("admin_get_dashboard_counts");
  if (error || !data) {
    return { ok: false, error: friendlyPhase4Error(error?.message ?? "Could not load counts.") };
  }
  return { ok: true, counts: data as AdminCounts };
}

export async function adminListUsers(
  search = ""
): Promise<{ ok: true; users: AdminUserRow[] } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client.rpc("admin_list_users", { p_search: search });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true, users: (data ?? []) as AdminUserRow[] };
}

export async function adminSetUserSuspended(
  userId: string,
  suspended: boolean,
  reason = ""
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client.rpc("admin_set_user_suspended", {
    p_user_id: userId,
    p_suspended: suspended,
    p_reason: reason,
  });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true };
}

export async function adminDecideApplication(
  applicationId: string,
  decision: "approved" | "rejected",
  note = ""
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client.rpc("admin_decide_seller_application", {
    p_application_id: applicationId,
    p_decision: decision,
    p_note: note,
  });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true };
}

export async function adminSetShopVerified(
  ownerId: string,
  verified: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client.rpc("admin_set_shop_verified", {
    p_owner_id: ownerId,
    p_verified: verified,
  });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true };
}

export async function adminSetListingHidden(
  listingId: string,
  hidden: boolean,
  reason = ""
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client.rpc("admin_set_listing_hidden", {
    p_listing_id: listingId,
    p_hidden: hidden,
    p_reason: reason,
  });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true };
}

export async function adminSetDemandHidden(
  demandId: string,
  hidden: boolean,
  reason = ""
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client.rpc("admin_set_demand_hidden", {
    p_demand_id: demandId,
    p_hidden: hidden,
    p_reason: reason,
  });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true };
}

export async function fetchReports(): Promise<
  { ok: true; reports: ReportRecord[] } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client
    .from("reports")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true, reports: (data ?? []) as ReportRecord[] };
}

export async function adminResolveReport(
  reportId: string,
  status: "resolved" | "dismissed",
  note = ""
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { error } = await client.rpc("admin_resolve_report", {
    p_report_id: reportId,
    p_status: status,
    p_note: note,
  });
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true };
}

export async function fetchAdminAuditLog(): Promise<
  { ok: true; rows: AdminAuditRow[] } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };
  const { data, error } = await client
    .from("admin_audit_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return { ok: false, error: friendlyPhase4Error(error.message) };
  return { ok: true, rows: (data ?? []) as AdminAuditRow[] };
}
