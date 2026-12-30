"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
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
    });
    setCreating(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setBatches((p) => [res.batch, ...p]);
    setNotice("Weekly baking batch published!");
  }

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
            className="grid gap-3 rounded-3xl border border-foreground/12 bg-surface p-5 sm:grid-cols-2 lg:grid-cols-6"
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
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Price"
              className="rounded-2xl border border-foreground/20 bg-background px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min="1"
                max="500"
                value={maxQty}
                onChange={(e) => setMaxQty(e.target.value)}
                placeholder="Limit"
                className="w-20 rounded-2xl border border-foreground/20 bg-background px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={creating}
                className="flex-1 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-ink cursor-pointer"
              >
                Post
              </button>
            </div>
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
                    Order by {new Date(batch.order_by_at).toLocaleDateString()} · {batch.unit}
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

        {reservations.length > 0 && (
          <section className="rounded-3xl border border-foreground/12 bg-surface p-6">
            <h2 className="text-lg font-bold">My reservations</h2>
            <ul className="mt-3 divide-y divide-foreground/10 text-sm">
              {reservations.map((res) => (
                <li key={res.id} className="flex items-center justify-between gap-2 py-2.5">
                  <span>
                    {res.quantity}× batch · <span className="uppercase text-xs font-bold">{res.status}</span>
                  </span>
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
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
