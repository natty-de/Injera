"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RoleGate } from "@/components/RoleGate";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import { formatListingPrice } from "@/lib/listings";
import {
  fetchSellerOrders,
  ORDER_STATUS_META,
  PAYMENT_METHOD_META,
  updateOrderStatus,
  type OrderRecord,
  type OrderStatus,
} from "@/lib/orders";

export function SellerOrdersClient() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [filter, setFilter] = useState<"ALL" | OrderStatus>("ALL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cancelTarget, setCancelTarget] = useState<OrderRecord | null>(null);

  const loadOrders = useCallback(async (sellerId: string) => {
    setLoading(true);
    setError("");
    const res = await fetchSellerOrders(sellerId);
    if (!res.ok) setError(res.error);
    else setOrders(res.orders);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u && (u.role === "seller" || u.role === "admin")) void loadOrders(u.id);
    });
    const unsub = subscribeToAuthChanges((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u && (u.role === "seller" || u.role === "admin")) void loadOrders(u.id);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadOrders]);

  const visible = useMemo(
    () => (filter === "ALL" ? orders : orders.filter((o) => o.status === filter)),
    [orders, filter]
  );

  async function stepOrder(order: OrderRecord, next: OrderStatus, markPaid?: boolean) {
    setError("");
    const res = await updateOrderStatus(order.id, next, markPaid ? "paid" : undefined);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOrders((prev) =>
      prev.map((row) =>
        row.id === order.id
          ? { ...row, status: next, payment_status: markPaid ? "paid" : row.payment_status }
          : row
      )
    );
  }

  if (!authReady || !user || (user.role !== "seller" && user.role !== "admin")) {
    return (
      <RoleGate
        authReady={authReady}
        user={user}
        allowed={["seller", "admin"]}
        title="Sign in to manage shop orders"
        message="Confirm, prepare, complete, or cancel incoming orders here."
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              Seller
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Shop Orders</h1>
          </div>
          <Link href="/seller/dashboard" className="text-sm font-semibold underline underline-offset-4">
            ← Dashboard
          </Link>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {(["ALL", "pending", "confirmed", "ready", "completed", "cancelled"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                filter === st
                  ? "bg-foreground text-background"
                  : "border border-foreground/15 bg-surface text-foreground/75"
              }`}
            >
              {st === "ALL" ? `All (${orders.length})` : ORDER_STATUS_META[st]}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadOrders(user.id)}
              className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="mt-6 h-48 animate-pulse rounded-3xl bg-surface" />
        ) : visible.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-foreground/20 bg-surface p-12 text-center text-sm text-foreground/65">
            No orders match this filter.
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {visible.map((order) => (
              <article key={order.id} className="rounded-3xl border border-foreground/12 bg-surface p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-foreground/12 pb-3">
                  <div>
                    <p className="text-base font-bold">{order.buyer_name}</p>
                    <p className="text-xs text-foreground/65">
                      {new Date(order.created_at).toLocaleString()} ·{" "}
                      {order.fulfillment === "pickup" ? "Pickup" : "Delivery"} ·{" "}
                      {PAYMENT_METHOD_META[order.payment_method].label} ({order.payment_status})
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

                <ul className="mt-3 space-y-1 text-sm">
                  {order.items.map((line) => (
                    <li key={line.id} className="flex justify-between">
                      <span>{line.quantity}× {line.title}</span>
                      <span className="font-semibold">
                        {formatListingPrice(line.unit_price * line.quantity, order.region)}
                      </span>
                    </li>
                  ))}
                </ul>

                {(order.delivery_address || order.note) && (
                  <div className="mt-3 rounded-2xl bg-background px-4 py-2.5 text-xs text-foreground/75 space-y-1">
                    {order.delivery_address && <p><strong>Address / pickup:</strong> {order.delivery_address}</p>}
                    {order.note && <p><strong>Buyer note:</strong> {order.note}</p>}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  {order.status === "pending" && (
                    <button type="button" onClick={() => void stepOrder(order, "confirmed")} className="rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink cursor-pointer">
                      Confirm order
                    </button>
                  )}
                  {order.status === "confirmed" && (
                    <button type="button" onClick={() => void stepOrder(order, "ready")} className="rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink cursor-pointer">
                      Mark ready
                    </button>
                  )}
                  {order.status === "ready" && (
                    <button type="button" onClick={() => void stepOrder(order, "completed", true)} className="rounded-full bg-foreground px-4 py-1.5 text-xs font-semibold text-background cursor-pointer">
                      Complete &amp; mark paid
                    </button>
                  )}
                  {(order.status === "pending" || order.status === "confirmed") && (
                    <button type="button" onClick={() => setCancelTarget(order)} className="rounded-full px-3 py-1.5 text-xs font-semibold text-foreground/65 hover:text-foreground cursor-pointer">
                      Cancel
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this order?"
        message="Reserved stock will be returned to your shop."
        confirmLabel="Cancel order"
        destructive
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          const target = cancelTarget;
          setCancelTarget(null);
          if (target) void stepOrder(target, "cancelled");
        }}
      />
    </div>
  );
}
