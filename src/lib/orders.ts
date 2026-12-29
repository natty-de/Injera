import type { ListingRegion } from "./listings.ts";
import { getSupabaseClient } from "./supabase.ts";

export type PaymentMethod = "bank-transfer" | "cash-on-pickup" | "card-demo";
export type PaymentStatus = "pending" | "paid" | "refunded";
export type OrderStatus =
  | "pending"
  | "confirmed"
  | "ready"
  | "completed"
  | "cancelled";

export interface OrderItemRecord {
  id: string;
  order_id: string;
  listing_id: string | null;
  title: string;
  unit: string;
  unit_price: number;
  quantity: number;
}

export interface OrderRecord {
  id: string;
  buyer_id: string;
  buyer_name: string;
  seller_id: string;
  seller_name: string;
  region: ListingRegion;
  fulfillment: "pickup" | "delivery";
  delivery_address: string;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  status: OrderStatus;
  total: number;
  note: string;
  created_at: string;
  updated_at: string;
  items: OrderItemRecord[];
}

export const PAYMENT_METHOD_META: Record<
  PaymentMethod,
  { label: string; note: string }
> = {
  "bank-transfer": {
    label: "Bank transfer",
    note: "Pay the seller directly after they confirm your order.",
  },
  "cash-on-pickup": {
    label: "Cash on pickup",
    note: "Pay in person when you collect your items.",
  },
  "card-demo": {
    label: "Card (coming soon)",
    note: "Logged as pending — live Stripe card checkout plugs in next.",
  },
};

export const ORDER_STATUS_META: Record<OrderStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  ready: "Ready",
  completed: "Completed",
  cancelled: "Cancelled",
};

async function attachOrderItems(rows: Record<string, unknown>[]): Promise<OrderRecord[]> {
  if (rows.length === 0) return [];
  const client = getSupabaseClient();
  if (!client) return [];

  const ids = rows.map((r) => String(r.id));
  const { data: itemsData } = await client
    .from("order_items")
    .select("*")
    .in("order_id", ids);

  const byOrder = new Map<string, OrderItemRecord[]>();
  for (const raw of (itemsData ?? []) as Record<string, unknown>[]) {
    const orderId = String(raw.order_id);
    const list = byOrder.get(orderId) ?? [];
    list.push({
      id: String(raw.id),
      order_id: orderId,
      listing_id: raw.listing_id ? String(raw.listing_id) : null,
      title: String(raw.title),
      unit: String(raw.unit ?? "each"),
      unit_price: Number(raw.unit_price ?? 0),
      quantity: Number(raw.quantity ?? 1),
    });
    byOrder.set(orderId, list);
  }

  return rows.map((r) => ({
    ...(r as unknown as OrderRecord),
    total: Number(r.total ?? 0),
    items: byOrder.get(String(r.id)) ?? [],
  }));
}

export async function placeOrderForSeller(params: {
  fulfillment: "pickup" | "delivery";
  deliveryAddress: string;
  paymentMethod: PaymentMethod;
  note: string;
  items: {
    listing_id: string;
    quantity: number;
  }[];
}): Promise<{ ok: true; order: OrderRecord } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  if (params.items.length === 0) {
    return { ok: false, error: "Cart group is empty." };
  }

  const { data: orderId, error: rpcError } = await client.rpc("place_order", {
    p_items: params.items.map((item) => ({
      listing_id: item.listing_id,
      quantity: item.quantity,
    })),
    p_fulfillment: params.fulfillment,
    p_delivery_address: params.deliveryAddress.trim(),
    p_payment_method: params.paymentMethod,
    p_note: params.note.trim(),
  });

  if (rpcError || !orderId) {
    return { ok: false, error: rpcError?.message ?? "Could not place order." };
  }

  const { data: orderData, error: fetchError } = await client
    .from("orders")
    .select("*")
    .eq("id", String(orderId))
    .single();

  if (fetchError || !orderData) {
    return { ok: false, error: fetchError?.message ?? "Order placed, but could not reload details." };
  }

  const [order] = await attachOrderItems([orderData as Record<string, unknown>]);
  return { ok: true, order };
}

export async function fetchBuyerOrders(
  buyerId: string
): Promise<{ ok: true; orders: OrderRecord[] } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("orders")
    .select("*")
    .eq("buyer_id", buyerId)
    .order("created_at", { ascending: false });

  if (error) return { ok: false, error: error.message };
  return {
    ok: true,
    orders: await attachOrderItems((data ?? []) as Record<string, unknown>[]),
  };
}

export async function fetchSellerOrders(
  sellerId: string
): Promise<{ ok: true; orders: OrderRecord[] } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { data, error } = await client
    .from("orders")
    .select("*")
    .eq("seller_id", sellerId)
    .order("created_at", { ascending: false });

  if (error) return { ok: false, error: error.message };
  return {
    ok: true,
    orders: await attachOrderItems((data ?? []) as Record<string, unknown>[]),
  };
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  paymentStatus?: PaymentStatus
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { error } = await client.rpc("update_order_status", {
    p_order_id: orderId,
    p_status: status,
    p_payment_status: paymentStatus ?? null,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
