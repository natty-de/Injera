"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RoleGate } from "@/components/RoleGate";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { useI18n } from "@/lib/i18n";
import { fetchActiveListings, formatListingPrice } from "@/lib/listings";
import {
  fetchBuyerOrders,
  ORDER_STATUS_META,
  PAYMENT_METHOD_META,
  updateOrderStatus,
  type OrderRecord,
} from "@/lib/orders";
import { submitOrderReview } from "@/lib/phase5";

const TIMELINE_STEPS = ["pending", "confirmed", "ready", "completed"] as const;

export function BuyerOrdersClient() {
  const { addItem, showToast } = useCart();
  const { t } = useI18n();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancelTarget, setCancelTarget] = useState<OrderRecord | null>(null);
  const [reviewOrder, setReviewOrder] = useState<OrderRecord | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  const loadOrders = useCallback(async (buyerId: string) => {
    setLoading(true);
    setError("");
    const res = await fetchBuyerOrders(buyerId);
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
      if (u && (u.role === "buyer" || u.role === "admin")) void loadOrders(u.id);
    });
    const unsub = subscribeToAuthChanges((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u && (u.role === "buyer" || u.role === "admin")) void loadOrders(u.id);
      else setOrders([]);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadOrders]);

  async function handleOrderAgain(order: OrderRecord) {
    setError("");
    const res = await fetchActiveListings();
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const byId = new Map(res.listings.map((l) => [l.id, l]));
    let added = 0;
    for (const line of order.items) {
      if (!line.listing_id) continue;
      const live = byId.get(line.listing_id);
      if (live && live.stock_qty > 0) {
        addItem(live, Math.min(line.quantity, live.stock_qty, live.max_per_buyer));
        added += 1;
      }
    }
    if (added === 0) {
      setError("None of the items from that order are currently available.");
      return;
    }
    showToast(`Added ${added} item(s) back to your cart`);
  }

  async function confirmCancel() {
    if (!cancelTarget) return;
    const target = cancelTarget;
    setCancelTarget(null);
    const res = await updateOrderStatus(target.id, "cancelled");
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOrders((prev) =>
      prev.map((o) => (o.id === target.id ? { ...o, status: "cancelled" } : o))
    );
    setNotice("Order cancelled and stock returned.");
  }

  if (!authReady || !user || (user.role !== "buyer" && user.role !== "admin")) {
    return (
      <RoleGate
        authReady={authReady}
        user={user}
        allowed={["buyer", "admin"]}
        title="Sign in to view your orders"
        message="Track pending, confirmed, ready, and completed orders here."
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
              {t("orders.eyebrow")}
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">{t("orders.title")}</h1>
          </div>
          <Link
            href="/shop"
            className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink hover:opacity-90"
          >
            {t("orders.browseShop")}
          </Link>
        </div>

        {notice && (
          <p className="mt-5 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-semibold">
            {notice}
          </p>
        )}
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
          <div className="mt-6 h-52 animate-pulse rounded-3xl bg-surface" />
        ) : orders.length === 0 ? (
          <div className="mt-8 rounded-[2rem] border border-dashed border-foreground/22 bg-surface p-14 text-center">
            <h2 className="text-lg font-bold">{t("orders.emptyTitle")}</h2>
            <p className="mt-2 text-sm text-foreground/70">
              When you place an order in Checkout, its live progress will appear here.
            </p>
            <Link
              href="/shop"
              className="mt-5 inline-flex rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink"
            >
              Go to Shop
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {orders.map((order) => {
              const currentStepIdx = TIMELINE_STEPS.indexOf(
                order.status as (typeof TIMELINE_STEPS)[number]
              );
              return (
                <article
                  key={order.id}
                  className="rounded-3xl border border-foreground/12 bg-surface p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground/12 pb-3">
                    <div>
                      <Link
                        href={`/store?id=${encodeURIComponent(order.seller_id)}`}
                        className="text-lg font-bold hover:text-accent"
                      >
                        {order.seller_name}
                      </Link>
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

                  {/* Status timeline */}
                  {order.status !== "cancelled" && (
                    <ol className="mt-4 grid grid-cols-4 gap-2 text-center text-[11px]">
                      {TIMELINE_STEPS.map((step, idx) => {
                        const done = idx <= currentStepIdx;
                        return (
                          <li
                            key={step}
                            className={`rounded-full border px-2 py-1 font-semibold ${
                              done
                                ? "border-accent bg-accent/15 text-foreground"
                                : "border-foreground/12 bg-background text-foreground/45"
                            }`}
                          >
                            {ORDER_STATUS_META[step]}
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  <ul className="mt-4 space-y-1 text-sm">
                    {order.items.map((line) => (
                      <li key={line.id} className="flex justify-between">
                        <span>
                          {line.quantity}× {line.title} ({line.unit})
                        </span>
                        <span className="font-semibold">
                          {formatListingPrice(line.unit_price * line.quantity, order.region)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-foreground/10 pt-3">
                    {order.status === "completed" && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewOrder(order);
                          setReviewRating(5);
                          setReviewComment("");
                        }}
                        className="rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink cursor-pointer"
                      >
                        {t("orders.leaveReview")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleOrderAgain(order)}
                      className="rounded-full border border-foreground/20 bg-background px-4 py-1.5 text-xs font-semibold hover:border-accent cursor-pointer"
                    >
                      {t("orders.orderAgain")}
                    </button>
                    {order.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(order)}
                        className="rounded-full px-4 py-1.5 text-xs font-semibold text-foreground/65 hover:text-foreground cursor-pointer"
                      >
                        {t("orders.cancel")}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this order?"
        message="This cancels your pending order and returns the reserved stock to the shop."
        confirmLabel="Cancel order"
        destructive
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => void confirmCancel()}
      />

      {reviewOrder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setReviewOrder(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-foreground/15 bg-background p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold">Review {reviewOrder.seller_name}</h2>
            <div className="mt-3 flex gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setReviewRating(n)}
                  className={`rounded-full border px-3 py-1 text-sm font-bold cursor-pointer ${
                    reviewRating >= n
                      ? "border-accent bg-accent text-accent-ink"
                      : "border-foreground/20"
                  }`}
                >
                  ★
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="How was your order?"
              className="mt-3 w-full rounded-2xl border border-foreground/20 bg-surface px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewOrder(null)}
                className="rounded-full border border-foreground/20 px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => {
                  setReviewBusy(true);
                  void submitOrderReview(reviewOrder.id, reviewRating, reviewComment).then((r) => {
                    setReviewBusy(false);
                    if (!r.ok) setError(r.error);
                    else {
                      setNotice("Review published! Thank you.");
                      setReviewOrder(null);
                    }
                  });
                }}
                className="rounded-full bg-accent px-5 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-50 cursor-pointer"
              >
                {reviewBusy ? "Posting..." : "Post review"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
