"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { InjeraIcon } from "@/components/InjeraLogo";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import { useCart, type CartEntry } from "@/lib/cart";
import { useI18n } from "@/lib/i18n";
import {
  fetchActiveListings,
  formatListingPrice,
  getAllowedHandoverOptions,
  getCategoryFallbackImage,
  type ListingRegion,
} from "@/lib/listings";
import {
  fetchBuyerOrders,
  ORDER_STATUS_META,
  PAYMENT_METHOD_META,
  placeOrderForSeller,
  updateOrderStatus,
  type OrderRecord,
  type PaymentMethod,
} from "@/lib/orders";

interface SellerCartGroup {
  seller_id: string;
  seller_name: string;
  region: ListingRegion;
  entries: CartEntry[];
  subtotal: number;
  allowedHandover: ("pickup" | "delivery")[];
}

export function CheckoutClient() {
  const { items, updateQty, removeItem, clearSeller, syncWithListings, showToast } =
    useCart();
  const { t } = useI18n();

  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersError, setOrdersError] = useState("");
  const [tab, setTab] = useState<"cart" | "orders">("cart");

  const [syncMessages, setSyncMessages] = useState<string[]>([]);
  const [fulfillmentBySeller, setFulfillmentBySeller] = useState<
    Record<string, "pickup" | "delivery">
  >({});
  const [addressBySeller, setAddressBySeller] = useState<Record<string, string>>({});
  const [paymentBySeller, setPaymentBySeller] = useState<Record<string, PaymentMethod>>({});
  const [noteBySeller, setNoteBySeller] = useState<Record<string, string>>({});
  const [placingSeller, setPlacingSeller] = useState<string | null>(null);
  const [cancelOrderTarget, setCancelOrderTarget] = useState<OrderRecord | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadOrders = useCallback(async (buyerId: string) => {
    setOrdersError("");
    const res = await fetchBuyerOrders(buyerId);
    if (!res.ok) {
      setOrdersError(res.error);
      return;
    }
    setOrders(res.orders);
  }, []);

  // Refresh live prices, stock, fulfillment, and availability on opening checkout.
  useEffect(() => {
    let active = true;
    void fetchActiveListings().then((res) => {
      if (!active || !res.ok) return;
      const sync = syncWithListings(res.listings);
      const msgs: string[] = [];
      if (sync.removedTitles.length > 0) {
        msgs.push(`Removed unavailable items: ${sync.removedTitles.join(", ")}.`);
      }
      if (sync.priceChangedTitles.length > 0) {
        msgs.push(`Updated prices for: ${sync.priceChangedTitles.join(", ")}.`);
      }
      if (sync.cappedTitles.length > 0) {
        msgs.push(`Adjusted quantity to available stock: ${sync.cappedTitles.join(", ")}.`);
      }
      if (msgs.length > 0) setSyncMessages(msgs);
    });
    return () => {
      active = false;
    };
  }, [syncWithListings]);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((sessionUser) => {
      if (!active) return;
      setUser(sessionUser);
      setAuthReady(true);
      if (sessionUser) void loadOrders(sessionUser.id);
    });

    const unsubscribe = subscribeToAuthChanges((sessionUser) => {
      if (!active) return;
      setUser(sessionUser);
      setAuthReady(true);
      if (sessionUser) void loadOrders(sessionUser.id);
      else setOrders([]);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadOrders]);

  const groups = useMemo<SellerCartGroup[]>(() => {
    const map = new Map<string, SellerCartGroup>();
    for (const entry of items) {
      let g = map.get(entry.seller_id);
      if (!g) {
        g = {
          seller_id: entry.seller_id,
          seller_name: entry.seller_name,
          region: entry.region,
          entries: [],
          subtotal: 0,
          allowedHandover: [],
        };
        map.set(entry.seller_id, g);
      }
      g.entries.push(entry);
      g.subtotal += entry.price * entry.quantity;
    }
    return Array.from(map.values()).map((g) => ({
      ...g,
      allowedHandover: getAllowedHandoverOptions(g.entries.map((e) => e.fulfillment)),
    }));
  }, [items]);

  async function handleCheckoutSeller(group: SellerCartGroup) {
    if (!user) {
      setError("Please sign in to place an order.");
      return;
    }
    if (group.allowedHandover.length === 0) {
      setError(
        "These items have incompatible handover rules (pickup-only + delivery-only). Remove one to place the order."
      );
      return;
    }

    const chosen =
      fulfillmentBySeller[group.seller_id] &&
      group.allowedHandover.includes(fulfillmentBySeller[group.seller_id])
        ? fulfillmentBySeller[group.seller_id]
        : group.allowedHandover[0];
    const address = (addressBySeller[group.seller_id] ?? "").trim();

    if (chosen === "delivery" && address.length === 0) {
      setError(`Please enter a delivery address for ${group.seller_name}.`);
      return;
    }

    setError("");
    setNotice("");
    setPlacingSeller(group.seller_id);

    try {
      const result = await placeOrderForSeller({
        fulfillment: chosen,
        deliveryAddress: address,
        paymentMethod: paymentBySeller[group.seller_id] ?? "bank-transfer",
        note: noteBySeller[group.seller_id] ?? "",
        items: group.entries.map((e) => ({
          listing_id: e.listing_id,
          quantity: e.quantity,
        })),
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      clearSeller(group.seller_id);
      setOrders((prev) => [result.order, ...prev]);
      setNotice(`Order placed with ${group.seller_name}!`);
      showToast("Order placed!");
      if (groups.length === 1) setTab("orders");
    } finally {
      setPlacingSeller(null);
    }
  }

  async function confirmCancelOrder() {
    if (!cancelOrderTarget) return;
    const target = cancelOrderTarget;
    setCancelOrderTarget(null);
    setError("");
    const res = await updateOrderStatus(target.id, "cancelled");
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOrders((prev) =>
      prev.map((o) => (o.id === target.id ? { ...o, status: "cancelled" } : o))
    );
    setNotice(`Order with ${target.seller_name} cancelled and stock restored.`);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              {t("checkout.eyebrow")}
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">{t("checkout.title")}</h1>
          </div>
          <Link
            href="/shop"
            className="text-sm font-semibold underline underline-offset-4 hover:opacity-75"
          >
            {t("checkout.continue")}
          </Link>
        </div>

        <div className="mt-6 flex items-center gap-2 border-b border-foreground/12 pb-3">
          <button
            type="button"
            onClick={() => setTab("cart")}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold cursor-pointer ${
              tab === "cart" ? "bg-foreground text-background" : "text-foreground/70"
            }`}
          >
            {t("checkout.tabCart")} ({items.reduce((s, i) => s + i.quantity, 0)})
          </button>
          <button
            type="button"
            onClick={() => setTab("orders")}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold cursor-pointer ${
              tab === "orders" ? "bg-foreground text-background" : "text-foreground/70"
            }`}
          >
            {t("checkout.tabOrders")} ({orders.length})
          </button>
        </div>

        {syncMessages.length > 0 && (
          <div className="mt-5 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm">
            <p className="font-semibold">Cart refreshed from live stock:</p>
            <ul className="mt-1 list-disc pl-5 text-xs text-foreground/80 space-y-0.5">
              {syncMessages.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        )}
        {notice && (
          <p className="mt-5 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-semibold">
            {notice}
          </p>
        )}
        {error && (
          <p className="mt-5 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-semibold">
            {error}
          </p>
        )}

        {tab === "cart" ? (
          groups.length === 0 ? (
            <div className="mt-8 rounded-[2rem] border border-dashed border-foreground/22 bg-surface px-6 py-16 text-center">
              <div className="mx-auto inline-flex items-center justify-center">
                <InjeraIcon className="h-14 w-14" />
              </div>
              <h2 className="mt-4 text-xl font-bold">{t("checkout.emptyTitle")}</h2>
              <p className="mt-2 text-sm text-foreground/70">
                Browse the Shop to add fresh injera, spices, and traditional goods.
              </p>
              <Link
                href="/shop"
                className="mt-6 inline-flex rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90"
              >
                {t("checkout.goShop")}
              </Link>
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              {groups.map((group) => {
                const rawChoice = fulfillmentBySeller[group.seller_id];
                const fulfillment =
                  rawChoice && group.allowedHandover.includes(rawChoice)
                    ? rawChoice
                    : group.allowedHandover[0] ?? "pickup";
                const paymentMethod = paymentBySeller[group.seller_id] ?? "bank-transfer";
                const incompatible = group.allowedHandover.length === 0;

                return (
                  <section
                    key={group.seller_id}
                    className="rounded-3xl border border-foreground/12 bg-surface p-6"
                  >
                    <div className="flex items-center justify-between border-b border-foreground/12 pb-3">
                      <h2 className="text-lg font-bold">{group.seller_name}</h2>
                      <span className="rounded-full bg-background px-3 py-1 font-mono text-xs font-bold">
                        {group.region}
                      </span>
                    </div>

                    <ul className="divide-y divide-foreground/10">
                      {group.entries.map((entry) => {
                        const maxAllowed = Math.min(
                          entry.stock_qty,
                          Math.max(1, entry.max_per_buyer || 50)
                        );
                        const atMax = maxAllowed > 0 && entry.quantity >= maxAllowed;
                        return (
                          <li
                            key={entry.listing_id}
                            className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={entry.image_url || getCategoryFallbackImage(entry.category)}
                                alt={entry.title}
                                className="h-16 w-20 shrink-0 rounded-xl object-cover"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold">{entry.title}</p>
                                <p className="text-xs text-foreground/65">
                                  {formatListingPrice(entry.price, entry.region)} · {entry.unit} ·{" "}
                                  {entry.stock_qty} in stock
                                  {entry.max_per_buyer < entry.stock_qty
                                    ? ` · max ${entry.max_per_buyer}/buyer`
                                    : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 sm:justify-end">
                              <div className="inline-flex items-center gap-2 rounded-full border border-foreground/15 bg-background px-2 py-0.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => updateQty(entry.listing_id, entry.quantity - 1)}
                                  className="h-6 w-6 rounded-full font-bold hover:bg-surface cursor-pointer"
                                >
                                  −
                                </button>
                                <span className="min-w-4 text-center font-semibold">
                                  {entry.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={atMax}
                                  onClick={() =>
                                    updateQty(entry.listing_id, entry.quantity + 1, maxAllowed)
                                  }
                                  className="h-6 w-6 rounded-full font-bold hover:bg-surface disabled:opacity-35 cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                              <span className="min-w-20 text-right text-sm font-bold">
                                {formatListingPrice(entry.price * entry.quantity, entry.region)}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeItem(entry.listing_id)}
                                className="text-xs text-foreground/60 hover:text-foreground cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    {incompatible && (
                      <p className="mt-4 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-xs font-semibold">
                        This seller&apos;s items have incompatible handover options (one is pickup-only, another is delivery-only). Remove one item to continue.
                      </p>
                    )}

                    {/* Fulfillment & Payment */}
                    <div className="mt-4 grid gap-4 border-t border-foreground/12 pt-4 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-foreground/65">
                          {t("checkout.handover")}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {group.allowedHandover.map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() =>
                                setFulfillmentBySeller((p) => ({
                                  ...p,
                                  [group.seller_id]: m,
                                }))
                              }
                              className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                                fulfillment === m
                                  ? "border-accent bg-accent text-accent-ink"
                                  : "border-foreground/15 bg-background"
                              }`}
                            >
                              {m === "pickup" ? t("checkout.pickup") : t("checkout.delivery")}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/65">
                          {t("checkout.paymentMethod")}
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentBySeller((p) => ({
                              ...p,
                              [group.seller_id]: e.target.value as PaymentMethod,
                            }))
                          }
                          className="mt-2 w-full rounded-xl border border-foreground/20 bg-background px-3 py-2 text-xs font-semibold focus:border-accent focus:outline-none"
                        >
                          {(Object.keys(PAYMENT_METHOD_META) as PaymentMethod[]).map((pm) => (
                            <option key={pm} value={pm}>
                              {PAYMENT_METHOD_META[pm].label}
                            </option>
                          ))}
                        </select>
                        <p className="mt-1 text-[11px] text-foreground/60">
                          {PAYMENT_METHOD_META[paymentMethod].note}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        required={fulfillment === "delivery"}
                        value={addressBySeller[group.seller_id] ?? ""}
                        onChange={(e) =>
                          setAddressBySeller((p) => ({
                            ...p,
                            [group.seller_id]: e.target.value,
                          }))
                        }
                        placeholder={
                          fulfillment === "pickup"
                            ? "Preferred pickup time / station (optional)"
                            : "Delivery address & postcode (required)"
                        }
                        className="rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                      <input
                        type="text"
                        value={noteBySeller[group.seller_id] ?? ""}
                        onChange={(e) =>
                          setNoteBySeller((p) => ({
                            ...p,
                            [group.seller_id]: e.target.value,
                          }))
                        }
                        placeholder="Optional note for seller"
                        className="rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-foreground/60">{t("checkout.orderTotal")}</p>
                        <p className="text-2xl font-bold">
                          {formatListingPrice(group.subtotal, group.region)}
                        </p>
                      </div>

                      {!authReady ? null : !user ? (
                        <Link
                          href="/login"
                          className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:opacity-90"
                        >
                          {t("checkout.signInOrder")}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled={incompatible || placingSeller === group.seller_id}
                          onClick={() => void handleCheckoutSeller(group)}
                          className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-50 cursor-pointer"
                        >
                          {placingSeller === group.seller_id
                            ? "Placing order..."
                            : `Place order with ${group.seller_name}`}
                        </button>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          )
        ) : !user ? (
          <div className="mt-8 rounded-3xl border border-foreground/12 bg-surface p-10 text-center">
            <p className="text-sm text-foreground/75">Sign in to view your orders.</p>
            <Link
              href="/login"
              className="mt-4 inline-flex rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink"
            >
              Sign in
            </Link>
          </div>
        ) : ordersError ? (
          <div className="mt-8 rounded-3xl border border-accent/40 bg-accent/10 p-10 text-center">
            <p className="text-sm font-semibold">Couldn&apos;t load your orders</p>
            <p className="mt-1 text-xs text-foreground/75">{ordersError}</p>
            <button
              type="button"
              onClick={() => void loadOrders(user.id)}
              className="mt-4 rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-8 rounded-[2rem] border border-dashed border-foreground/22 bg-surface p-14 text-center">
            <h2 className="text-lg font-bold">No orders placed yet</h2>
            <Link
              href="/shop"
              className="mt-4 inline-flex rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink"
            >
              Visit Shop
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {orders.map((order) => (
              <article
                key={order.id}
                className="rounded-3xl border border-foreground/12 bg-surface p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground/12 pb-3">
                  <div>
                    <p className="text-base font-bold">{order.seller_name}</p>
                    <p className="text-xs text-foreground/65">
                      {new Date(order.created_at).toLocaleString()} ·{" "}
                      {order.fulfillment === "pickup" ? "Pickup" : "Delivery"} ·{" "}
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
                <ul className="mt-3 space-y-1 text-sm">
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
                {order.status === "pending" && (
                  <div className="mt-4 flex justify-end border-t border-foreground/10 pt-3">
                    <button
                      type="button"
                      onClick={() => setCancelOrderTarget(order)}
                      className="rounded-full border border-foreground/20 px-4 py-1.5 text-xs font-semibold text-foreground/75 hover:border-accent hover:text-foreground cursor-pointer"
                    >
                      Cancel order
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(cancelOrderTarget)}
        title="Cancel this order?"
        message={
          cancelOrderTarget
            ? `Your pending order with ${cancelOrderTarget.seller_name} will be cancelled and its reserved stock will return to the shop.`
            : ""
        }
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        destructive
        onCancel={() => setCancelOrderTarget(null)}
        onConfirm={() => void confirmCancelOrder()}
      />
    </div>
  );
}
