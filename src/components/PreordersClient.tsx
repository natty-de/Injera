"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AppHeader } from "@/components/AppHeader";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import { formatListingPrice } from "@/lib/listings";
import {
  cancelPreorder,
  createPreorderBatch,
  fetchMyPreorderReservations,
  fetchOpenPreorderBatches,
  reservePreorder,
  type PreorderBatchRecord,
  type PreorderReservationRecord,
} from "@/lib/phase6";

export function PreordersClient() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [batches, setBatches] = useState<PreorderBatchRecord[]>([]);
  const [reservations, setReservations] = useState<PreorderReservationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [title, setTitle] = useState("Friday Fresh Teff Injera");
  const [bakeDay, setBakeDay] = useState("Friday morning");
  const [region, setRegion] = useState<"UK" | "KR">("UK");
  const [price, setPrice] = useState("12");
  const [maxQty, setMaxQty] = useState("20");
  const [maxPerBuyer, setMaxPerBuyer] = useState("5");
  const [creating, setCreating] = useState(false);

  const loadAll = useCallback(async (sessionUser: SessionUser | null) => {
    setLoading(true);
    setError("");
    const bRes = await fetchOpenPreorderBatches();
    if (!bRes.ok) {
      setError(bRes.error);
      setLoading(false);
      return;
    }
    setBatches(bRes.batches);
    if (sessionUser) {
      const rRes = await fetchMyPreorderReservations();
      if (rRes.ok) setReservations(rRes.reservations);
    } else {
      setReservations([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((u) => {
      if (!active) return;
      setUser(u);
      void loadAll(u);
    });
    const unsub = subscribeToAuthChanges((u) => {
      if (!active) return;
      setUser(u);
      void loadAll(u);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadAll]);

  async function handleCreateBatch(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError("");
    setCreating(true);
    const deadline = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString();
    const res = await createPreorderBatch({
      sellerId: user.id,
      title,
      bakeDay,
      orderByAt: deadline,
      price: Number(price) || 12,
      region,
      unit: "pack of 10",
      maxQty: Math.max(1, Math.floor(Number(maxQty) || 20)),
      maxPerBuyer: Math.max(1, Math.min(100, Math.floor(Number(maxPerBuyer) || 5))),
    });
    setCreating(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setBatches((p) => [res.batch, ...p]);
    setNotice("Weekly baking batch published!");
  }

  const batchById = useMemo(
    () => new Map(batches.map((b) => [b.id, b])),
    [batches]
  );

  const myBuyerReservations = useMemo(
    () => (user ? reservations.filter((r) => r.buyer_id === user.id) : []),
    [reservations, user]
  );

  const sellerReservations = useMemo(
    () =>
      user
        ? reservations.filter((r) => batchById.get(r.batch_id)?.seller_id === user.id)
        : [],
    [reservations, batchById, user]
  );

  const canCreate = user && (user.role === "seller" || user.role === "admin");

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground pb-20 md:pb-0">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
            Weekly Baking
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Injera Pre-orders</h1>
          <p className="mt-1 text-sm text-foreground/70">
            Reserve a fresh batch before the baker&apos;s order-by deadline.
          </p>
        </div>

        {notice && (
          <p className="rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-semibold">
            {notice}
          </p>
        )}
        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadAll(user)}
              className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {canCreate && (
          <form
            onSubmit={handleCreateBatch}
            className="grid gap-3 rounded-3xl border border-foreground/12 bg-surface p-5 sm:grid-cols-2 lg:grid-cols-7"
          >
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Batch title"
              className="rounded-2xl border border-foreground/20 bg-background px-3 py-2 text-sm lg:col-span-2"
            />
            <input
              required
              value={bakeDay}
              onChange={(e) => setBakeDay(e.target.value)}
              placeholder="Bake day"
              className="rounded-2xl border border-foreground/20 bg-background px-3 py-2 text-sm"
            />
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value === "KR" ? "KR" : "UK")}
              className="rounded-2xl border border-foreground/20 bg-background px-3 py-2 text-sm"
            >
              <option value="UK">UK (£)</option>
              <option value="KR">KR (₩)</option>
            </select>
            <input
              type="number"
              min="1"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Price"
              aria-label="Unit price"
              className="rounded-2xl border border-foreground/20 bg-background px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min="1"
                max="500"
                value={maxQty}
                onChange={(e) => setMaxQty(e.target.value)}
                placeholder="Batch max"
                aria-label="Total batch limit"
                title="Total batch limit"
                className="w-full rounded-2xl border border-foreground/20 bg-background px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="1"
                max="100"
                value={maxPerBuyer}
                onChange={(e) => setMaxPerBuyer(e.target.value)}
                placeholder="Per buyer"
                aria-label="Per-buyer limit"
                title="Per-buyer limit (default 5)"
                className="w-full rounded-2xl border border-foreground/20 bg-background px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-ink cursor-pointer"
            >
              {creating ? "Saving..." : "Post batch"}
            </button>
          </form>
        )}

        {loading ? (
          <div className="h-44 animate-pulse rounded-3xl bg-surface" />
        ) : batches.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-foreground/22 bg-surface p-12 text-center text-sm text-foreground/65">
            No open pre-order baking batches yet.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {batches.map((batch) => {
              const left = Math.max(0, batch.max_qty - batch.reserved_qty);
              return (
                <article
                  key={batch.id}
                  className="rounded-3xl border border-foreground/12 bg-surface p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                        {batch.bake_day}
                      </p>
                      <h2 className="text-lg font-bold">{batch.title}</h2>
                    </div>
                    <span className="rounded-full bg-background px-2.5 py-1 font-mono text-[11px] font-bold">
                      {left} left
                    </span>
                  </div>
                  <p className="text-xs text-foreground/65">
                    Order by {new Date(batch.order_by_at).toLocaleDateString()} · {batch.unit} · max{" "}
                    {batch.max_per_buyer}/buyer
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-foreground/12">
                    <span className="text-xl font-bold text-accent">
                      {formatListingPrice(batch.price, batch.region)}
                    </span>
                    {user && user.id !== batch.seller_id && user.role !== "seller" && (
                      <button
                        type="button"
                        disabled={left <= 0}
                        onClick={() =>
                          void reservePreorder(batch.id, 1).then((r) => {
                            if (!r.ok) setError(r.error);
                            else {
                              setNotice(`Reserved 1 place in "${batch.title}"!`);
                              void loadAll(user);
                            }
                          })
                        }
                        className="rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:opacity-40 cursor-pointer"
                      >
                        {left <= 0 ? "Batch full" : "Reserve 1"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Buyer's own reservations (shows saved unit_price & total) */}
        {myBuyerReservations.length > 0 && (
          <section className="rounded-3xl border border-foreground/12 bg-surface p-6">
            <h2 className="text-lg font-bold">My reservations</h2>
            <ul className="mt-3 divide-y divide-foreground/10 text-sm">
              {myBuyerReservations.map((res) => {
                const batch = batchById.get(res.batch_id);
                const rgn = batch?.region ?? "UK";
                return (
                  <li key={res.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-semibold">
                        {batch?.title ?? "Baking batch"} · {res.quantity}×{" "}
                        {formatListingPrice(res.unit_price, rgn)} ={" "}
                        <span className="text-accent">
                          {formatListingPrice(res.unit_price * res.quantity, rgn)}
                        </span>
                      </p>
                      <p className="text-xs text-foreground/60 uppercase font-bold">{res.status}</p>
                    </div>
                    {res.status === "reserved" && (
                      <button
                        type="button"
                        onClick={() =>
                          void cancelPreorder(res.id).then((r) => {
                            if (!r.ok) setError(r.error);
                            else {
                              setNotice("Reservation cancelled.");
                              void loadAll(user);
                            }
                          })
                        }
                        className="rounded-full border border-foreground/20 px-3 py-1 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Seller view: who reserved what (with saved unit_price & total) */}
        {sellerReservations.length > 0 && (
          <section className="rounded-3xl border border-accent/35 bg-surface p-6">
            <h2 className="text-lg font-bold">Reservations on your batches ({sellerReservations.length})</h2>
            <ul className="mt-3 divide-y divide-foreground/10 text-sm">
              {sellerReservations.map((res) => {
                const batch = batchById.get(res.batch_id);
                const rgn = batch?.region ?? "UK";
                return (
                  <li key={res.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="font-bold">
                        {res.buyer_name} — {res.quantity}× {batch?.title ?? "Batch"}
                      </p>
                      <p className="text-xs text-foreground/65">
                        {formatListingPrice(res.unit_price, rgn)} each · Total{" "}
                        {formatListingPrice(res.unit_price * res.quantity, rgn)}
                        {res.note ? ` · Note: ${res.note}` : ""}
                      </p>
                    </div>
                    <span className="rounded-full bg-background px-3 py-1 text-xs font-bold uppercase">
                      {res.status}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
