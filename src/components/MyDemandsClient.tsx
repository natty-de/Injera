"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RoleGate } from "@/components/RoleGate";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import {
  acceptOffer,
  declineOffer,
  deleteDemand,
  fetchDemandOffers,
  fetchDemands,
  type DemandOfferRecord,
  type DemandRecord,
} from "@/lib/demands";
import { formatListingPrice } from "@/lib/listings";

export function MyDemandsClient() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [demands, setDemands] = useState<DemandRecord[]>([]);
  const [offers, setOffers] = useState<DemandOfferRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const loadMine = useCallback(async (buyerId: string) => {
    setLoading(true);
    setError("");
    const [dRes, oRes] = await Promise.all([fetchDemands(), fetchDemandOffers()]);
    if (dRes.ok) setDemands(dRes.demands.filter((d) => d.buyer_id === buyerId));
    else setError(dRes.error);
    if (oRes.ok) setOffers(oRes.offers);
    else setError((p) => p || oRes.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u && (u.role === "buyer" || u.role === "admin")) void loadMine(u.id);
    });
    const unsub = subscribeToAuthChanges((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u && (u.role === "buyer" || u.role === "admin")) void loadMine(u.id);
      else setDemands([]);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadMine]);

  async function decide(offer: DemandOfferRecord, action: "accept" | "decline") {
    setError("");
    const res = action === "accept" ? await acceptOffer(offer.id) : await declineOffer(offer.id);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (action === "accept") {
      setOffers((prev) =>
        prev.map((o) => {
          if (o.id === offer.id) return { ...o, status: "accepted" };
          if (o.demand_id === offer.demand_id && o.status === "pending") {
            return { ...o, status: "declined" };
          }
          return o;
        })
      );
      setDemands((prev) =>
        prev.map((d) => (d.id === offer.demand_id ? { ...d, status: "fulfilled" } : d))
      );
      setNotice(`Accepted offer from ${offer.seller_name}!`);
    } else {
      setOffers((prev) =>
        prev.map((o) => (o.id === offer.id ? { ...o, status: "declined" } : o))
      );
    }
  }

  if (!authReady || !user || (user.role !== "buyer" && user.role !== "admin")) {
    return (
      <RoleGate
        authReady={authReady}
        user={user}
        allowed={["buyer", "admin"]}
        title="Sign in to view your requests"
        message="See all your posted demands and incoming seller offers side by side."
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              Buyer
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">My Demands &amp; Offers</h1>
          </div>
          <Link
            href="/demands"
            className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink hover:opacity-90"
          >
            + Post new demand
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
              onClick={() => void loadMine(user.id)}
              className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="mt-6 h-52 animate-pulse rounded-3xl bg-surface" />
        ) : demands.length === 0 ? (
          <div className="mt-8 rounded-[2rem] border border-dashed border-foreground/22 bg-surface p-14 text-center">
            <h2 className="text-lg font-bold">You haven&apos;t posted any demands yet</h2>
            <Link
              href="/demands"
              className="mt-5 inline-flex rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink"
            >
              Go to Demands
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {demands.map((demand) => {
              const related = offers.filter((o) => o.demand_id === demand.id);
              return (
                <article
                  key={demand.id}
                  className="grid gap-6 rounded-3xl border border-foreground/12 bg-surface p-6 lg:grid-cols-[1fr_1.2fr]"
                >
                  <div>
                    <span className="rounded-full bg-background px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-accent">
                      {demand.status}
                    </span>
                    <h2 className="mt-2 text-xl font-bold">{demand.title}</h2>
                    {demand.description && (
                      <p className="mt-2 text-sm text-foreground/75">{demand.description}</p>
                    )}
                    <p className="mt-3 text-xs text-foreground/60">
                      {demand.region} · {demand.city} · Qty: {demand.quantity_note}
                      {demand.budget ? ` · Budget: ${formatListingPrice(demand.budget, demand.region)}` : ""}
                    </p>
                    <button
                      type="button"
                      onClick={() => setDeleteId(demand.id)}
                      className="mt-4 text-xs font-semibold text-foreground/60 hover:text-foreground cursor-pointer"
                    >
                      Delete demand
                    </button>
                  </div>

                  <div className="space-y-3 border-t border-foreground/12 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-foreground/60">
                      Offers ({related.length})
                    </p>
                    {related.length === 0 ? (
                      <p className="text-sm text-foreground/60">No offers yet.</p>
                    ) : (
                      related.map((offer) => (
                        <div
                          key={offer.id}
                          className="rounded-2xl border border-foreground/12 bg-background p-4 text-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold">{offer.seller_name}</span>
                            <span className="font-bold text-accent">
                              {formatListingPrice(offer.price, offer.region)}
                            </span>
                          </div>
                          {offer.message && (
                            <p className="mt-1 text-xs text-foreground/75">{offer.message}</p>
                          )}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="rounded-full bg-surface px-2.5 py-0.5 font-semibold uppercase">
                              {offer.status}
                            </span>
                            {demand.status === "open" && offer.status === "pending" && (
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => void decide(offer, "accept")}
                                  className="rounded-full bg-accent px-3.5 py-1 font-semibold text-accent-ink cursor-pointer"
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void decide(offer, "decline")}
                                  className="rounded-full border border-foreground/20 px-3.5 py-1 font-semibold cursor-pointer"
                                >
                                  Decline
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete this demand?"
        message="This removes your request and any offers attached to it."
        confirmLabel="Delete demand"
        destructive
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          const id = deleteId;
          setDeleteId(null);
          if (!id) return;
          void deleteDemand(id).then((r) => {
            if (!r.ok) setError(r.error);
            else setDemands((p) => p.filter((d) => d.id !== id));
          });
        }}
      />
    </div>
  );
}
