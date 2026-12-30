"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { RoleGate } from "@/components/RoleGate";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import { fetchDemandOffers, fetchDemands, type DemandOfferRecord, type DemandRecord } from "@/lib/demands";
import { formatListingPrice } from "@/lib/listings";

export function SellerOffersClient() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [offers, setOffers] = useState<DemandOfferRecord[]>([]);
  const [demandsById, setDemandsById] = useState<Map<string, DemandRecord>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadOffers = useCallback(async (sellerId: string) => {
    setLoading(true);
    setError("");
    const [oRes, dRes] = await Promise.all([fetchDemandOffers(), fetchDemands()]);
    if (oRes.ok) setOffers(oRes.offers.filter((o) => o.seller_id === sellerId));
    else setError(oRes.error);
    if (dRes.ok) setDemandsById(new Map(dRes.demands.map((d) => [d.id, d])));
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u && (u.role === "seller" || u.role === "admin")) void loadOffers(u.id);
    });
    const unsub = subscribeToAuthChanges((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u && (u.role === "seller" || u.role === "admin")) void loadOffers(u.id);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadOffers]);

  if (!authReady || !user || (user.role !== "seller" && user.role !== "admin")) {
    return (
      <RoleGate
        authReady={authReady}
        user={user}
        allowed={["seller", "admin"]}
        title="Sign in to view your offers"
        message="Track offers you sent on buyer demands and whether they were accepted."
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
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Offers Sent</h1>
          </div>
          <Link href="/demands" className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink">
            Browse Demands
          </Link>
        </div>

        {error && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm">
            <span>{error}</span>
            <button type="button" onClick={() => void loadOffers(user.id)} className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer">
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="mt-6 h-48 animate-pulse rounded-3xl bg-surface" />
        ) : offers.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-foreground/20 bg-surface p-12 text-center text-sm text-foreground/65">
            You haven&apos;t sent any offers yet.
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {offers.map((offer) => {
              const demand = demandsById.get(offer.demand_id);
              return (
                <article key={offer.id} className="rounded-3xl border border-foreground/12 bg-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">{demand?.title ?? "Buyer demand"}</p>
                      <p className="text-xs text-foreground/65">
                        {new Date(offer.created_at).toLocaleString()}
                        {offer.ready_note ? ` · ${offer.ready_note}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-background px-3 py-1 text-xs font-bold uppercase">
                        {offer.status}
                      </span>
                      <span className="text-lg font-bold text-accent">
                        {formatListingPrice(offer.price, offer.region)}
                      </span>
                    </div>
                  </div>
                  {offer.message && <p className="mt-2 text-sm text-foreground/75">{offer.message}</p>}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
