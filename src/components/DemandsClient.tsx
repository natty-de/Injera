"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { InjeraIcon } from "@/components/InjeraLogo";
import { ReportButton } from "@/components/ReportButton";
import { getSessionUser, ROLE_META, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import {
  acceptOffer,
  createDemand,
  createDemandOffer,
  declineOffer,
  deleteDemand,
  deleteOffer,
  fetchDemandOffers,
  fetchDemands,
  type DemandFormInput,
  type DemandOfferRecord,
  type DemandRecord,
} from "@/lib/demands";
import {
  CATEGORY_OPTIONS,
  formatFulfillmentLabel,
  formatListingPrice,
  getCategoryLabel,
  type ListingCategory,
  type ListingContactApp,
  type ListingFulfillment,
  type ListingRegion,
} from "@/lib/listings";

const EMPTY_DEMAND: DemandFormInput = {
  title: "",
  description: "",
  category: "food-spices",
  region: "UK",
  city: "London",
  quantity_note: "1 pack",
  budget: null,
  needed_by: "",
  fulfillment: "both",
};

export function DemandsClient() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [demands, setDemands] = useState<DemandRecord[]>([]);
  const [offers, setOffers] = useState<DemandOfferRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [regionFilter, setRegionFilter] = useState<"ALL" | ListingRegion>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | ListingCategory>("ALL");

  // Buyer post demand form
  const [showPostForm, setShowPostForm] = useState(false);
  const [demandForm, setDemandForm] = useState<DemandFormInput>(EMPTY_DEMAND);
  const [budgetInput, setBudgetInput] = useState("");
  const [postingDemand, setPostingDemand] = useState(false);

  // Seller offer form (inline under chosen demand)
  const [offeringDemandId, setOfferingDemandId] = useState<string | null>(null);
  const [offerPrice, setOfferPrice] = useState("");
  const [offerReady, setOfferReady] = useState("");
  const [offerMessage, setOfferMessage] = useState("");
  const [offerApp, setOfferApp] = useState<ListingContactApp>("WhatsApp");
  const [offerHandle, setOfferHandle] = useState("");
  const [sendingOffer, setSendingOffer] = useState(false);
  const [confirmDeleteDemandId, setConfirmDeleteDemandId] = useState<string | null>(null);
  const [confirmWithdrawOfferId, setConfirmWithdrawOfferId] = useState<string | null>(null);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError("");
    const [dRes, oRes] = await Promise.all([fetchDemands(), fetchDemandOffers()]);
    if (dRes.ok) setDemands(dRes.demands);
    else setError(dRes.error);
    if (oRes.ok) setOffers(oRes.offers);
    else setError((prev) => prev || oRes.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((sessionUser) => {
      if (!active) return;
      setUser(sessionUser);
      setAuthReady(true);
      if (sessionUser) void loadBoard();
    });

    const unsubscribe = subscribeToAuthChanges((sessionUser) => {
      if (!active) return;
      setUser(sessionUser);
      setAuthReady(true);
      if (sessionUser) void loadBoard();
      else {
        setDemands([]);
        setOffers([]);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadBoard]);

  const canPostDemand = user?.role === "buyer" || user?.role === "admin";
  const canMakeOffer = user?.role === "seller" || user?.role === "admin";

  const filtered = useMemo(() => {
    return demands.filter((d) => {
      if (regionFilter !== "ALL" && d.region !== regionFilter) return false;
      if (categoryFilter !== "ALL" && d.category !== categoryFilter) return false;
      return true;
    });
  }, [demands, regionFilter, categoryFilter]);

  async function handlePostDemand(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError("");
    setNotice("");
    setPostingDemand(true);

    try {
      const result = await createDemand(user.id, {
        ...demandForm,
        budget: Number(budgetInput) > 0 ? Number(budgetInput) : null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDemands((prev) => [result.demand, ...prev]);
      setDemandForm(EMPTY_DEMAND);
      setBudgetInput("");
      setShowPostForm(false);
      setNotice("Demand posted! Sellers can now send you offers.");
    } finally {
      setPostingDemand(false);
    }
  }

  async function handleSendOffer(e: FormEvent, demand: DemandRecord) {
    e.preventDefault();
    if (!user) return;
    setError("");
    setNotice("");
    setSendingOffer(true);

    try {
      const result = await createDemandOffer(user.id, {
        demand_id: demand.id,
        price: Number(offerPrice),
        region: demand.region,
        message: offerMessage,
        ready_note: offerReady,
        contact_app: offerApp,
        contact_handle: offerHandle,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOffers((prev) => [result.offer, ...prev]);
      setOfferingDemandId(null);
      setOfferPrice("");
      setOfferReady("");
      setOfferMessage("");
      setNotice("Offer sent to buyer!");
    } finally {
      setSendingOffer(false);
    }
  }

  async function handleOfferDecision(
    offer: DemandOfferRecord,
    decision: "accepted" | "declined"
  ) {
    setError("");
    const res =
      decision === "accepted"
        ? await acceptOffer(offer.id)
        : await declineOffer(offer.id);
    if (!res.ok) {
      setError(res.error);
      return;
    }

    if (decision === "accepted") {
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
        prev.map((d) =>
          d.id === offer.demand_id ? { ...d, status: "fulfilled" } : d
        )
      );
      setNotice(`Accepted offer from ${offer.seller_name}!`);
    } else {
      setOffers((prev) =>
        prev.map((o) => (o.id === offer.id ? { ...o, status: "declined" } : o))
      );
    }
  }

  async function handleDeleteDemand(id: string) {
    const res = await deleteDemand(id);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDemands((prev) => prev.filter((d) => d.id !== id));
    setNotice("Demand removed.");
  }

  async function handleWithdrawOffer(id: string) {
    const res = await deleteOffer(id);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOffers((prev) => prev.filter((o) => o.id !== id));
    setNotice("Offer withdrawn.");
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {!authReady ? (
          <div className="h-52 animate-pulse rounded-[2rem] bg-surface" />
        ) : !user ? (
          <div className="mx-auto max-w-lg rounded-[2rem] border border-foreground/12 bg-surface p-10 text-center">
            <div className="mx-auto inline-flex items-center justify-center">
              <InjeraIcon className="h-14 w-14" />
            </div>
            <h1 className="mt-5 text-2xl font-bold">Sign in to view Demands</h1>
            <p className="mt-2.5 text-sm text-foreground/72">
              Buyers post what they need here, and verified sellers respond with
              custom offers.
            </p>
            <Link
              href="/login"
              className="mt-6 inline-flex rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:opacity-90"
            >
              Sign in / Create account
            </Link>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  Demands Board · {ROLE_META[user.role].label}
                </p>
                <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
                  {user.role === "seller"
                    ? "Buyer requests & offers"
                    : "Post what you need"}
                </h1>
                <p className="mt-1 text-sm text-foreground/70">
                  {user.role === "seller"
                    ? "Browse open buyer demands and send your best price and pickup/delivery offer."
                    : "Can't find an item in the Shop? Post a demand and let sellers come to you."}
                </p>
              </div>

              {canPostDemand && (
                <button
                  type="button"
                  onClick={() => setShowPostForm((prev) => !prev)}
                  className="shrink-0 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
                >
                  {showPostForm ? "Close form" : "+ Post a demand"}
                </button>
              )}
            </div>

            {notice && (
              <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-medium">
                <span>{notice}</span>
                <button type="button" onClick={() => setNotice("")} className="text-xs underline cursor-pointer">
                  Dismiss
                </button>
              </div>
            )}
            {error && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-medium">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => void loadBoard()}
                  className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Post Demand Form (Buyers & Admins) */}
            {showPostForm && canPostDemand && (
              <form
                onSubmit={handlePostDemand}
                className="mt-6 space-y-4 rounded-[2rem] border border-foreground/12 bg-surface p-6 sm:p-8"
              >
                <h2 className="text-lg font-bold">New buyer demand</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="d-title" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      What do you need? *
                    </label>
                    <input
                      id="d-title"
                      required
                      value={demandForm.title}
                      onChange={(e) => setDemandForm((p) => ({ ...p, title: e.target.value }))}
                      placeholder="e.g. Need 15 fresh teff injera for Sunday family dinner"
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="d-cat" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Category
                    </label>
                    <select
                      id="d-cat"
                      value={demandForm.category}
                      onChange={(e) =>
                        setDemandForm((p) => ({ ...p, category: e.target.value as ListingCategory }))
                      }
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    >
                      {CATEGORY_OPTIONS.map((c) => (
                        <option key={c.slug} value={c.slug}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="d-reg" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Region
                    </label>
                    <select
                      id="d-reg"
                      value={demandForm.region}
                      onChange={(e) => {
                        const r = e.target.value as ListingRegion;
                        setDemandForm((p) => ({
                          ...p,
                          region: r,
                          city: r === "UK" ? "London" : "Seoul",
                        }));
                      }}
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    >
                      <option value="UK">UK (£)</option>
                      <option value="KR">Korea (₩)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="d-city" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      City *
                    </label>
                    <input
                      id="d-city"
                      required
                      value={demandForm.city}
                      onChange={(e) => setDemandForm((p) => ({ ...p, city: e.target.value }))}
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="d-qty" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Quantity needed
                    </label>
                    <input
                      id="d-qty"
                      value={demandForm.quantity_note}
                      onChange={(e) => setDemandForm((p) => ({ ...p, quantity_note: e.target.value }))}
                      placeholder="15 pieces / 2 kg"
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="d-bud" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Target budget ({demandForm.region === "UK" ? "£" : "₩"}, optional)
                    </label>
                    <input
                      id="d-bud"
                      type="number"
                      min="1"
                      value={budgetInput}
                      onChange={(e) => setBudgetInput(e.target.value)}
                      placeholder={demandForm.region === "UK" ? "20" : "30000"}
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="d-by" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Needed by (optional)
                    </label>
                    <input
                      id="d-by"
                      value={demandForm.needed_by}
                      onChange={(e) => setDemandForm((p) => ({ ...p, needed_by: e.target.value }))}
                      placeholder="This Saturday"
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="d-ful" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                      Handover
                    </label>
                    <select
                      id="d-ful"
                      value={demandForm.fulfillment}
                      onChange={(e) =>
                        setDemandForm((p) => ({
                          ...p,
                          fulfillment: e.target.value as ListingFulfillment,
                        }))
                      }
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    >
                      <option value="both">Pickup or Delivery</option>
                      <option value="pickup">Pickup only</option>
                      <option value="delivery">Delivery only</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="d-desc" className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                    Extra details
                  </label>
                  <textarea
                    id="d-desc"
                    rows={2}
                    value={demandForm.description}
                    onChange={(e) => setDemandForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Spice level, 100% teff preference, meetup station..."
                    className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={postingDemand}
                  className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {postingDemand ? "Posting..." : "Publish demand"}
                </button>
              </form>
            )}

            {/* Filters */}
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {(["ALL", "UK", "KR"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRegionFilter(r)}
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer ${
                    regionFilter === r
                      ? "bg-foreground text-background"
                      : "border border-foreground/15 bg-surface text-foreground/75"
                  }`}
                >
                  {r === "ALL" ? "All regions" : r === "UK" ? "UK (£)" : "Korea (₩)"}
                </button>
              ))}
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() =>
                    setCategoryFilter(categoryFilter === cat.slug ? "ALL" : cat.slug)
                  }
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer ${
                    categoryFilter === cat.slug
                      ? "bg-accent text-accent-ink"
                      : "border border-foreground/15 bg-surface text-foreground/75"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Demands list */}
            {loading ? (
              <div className="mt-6 h-40 animate-pulse rounded-3xl bg-surface" />
            ) : filtered.length === 0 ? (
              <div className="mt-6 rounded-[2rem] border border-dashed border-foreground/22 bg-surface px-6 py-14 text-center">
                <h2 className="text-xl font-bold">No demands posted yet</h2>
                <p className="mt-2 text-sm text-foreground/70">
                  {canPostDemand
                    ? "Be the first buyer to post what you're looking for."
                    : "Check back soon as buyers post requests from the UK and South Korea."}
                </p>
              </div>
            ) : (
              <div className="mt-6 space-y-5">
                {filtered.map((demand) => {
                  const demandOffers = offers.filter((o) => o.demand_id === demand.id);
                  const isOwner = user.id === demand.buyer_id;

                  return (
                    <article
                      key={demand.id}
                      className="rounded-3xl border border-foreground/12 bg-surface p-6"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="rounded-full bg-accent px-2.5 py-0.5 font-bold text-accent-ink">
                              {demand.status}
                            </span>
                            <span className="font-semibold uppercase tracking-wider text-accent">
                              {getCategoryLabel(demand.category)}
                            </span>
                            <span className="font-mono font-semibold text-foreground/65">
                              {demand.region} · {demand.city}
                            </span>
                          </div>
                          <h2 className="mt-2 text-xl font-bold tracking-tight">
                            {demand.title}
                          </h2>
                          {demand.description && (
                            <p className="mt-1.5 text-sm leading-relaxed text-foreground/75">
                              {demand.description}
                            </p>
                          )}
                          <p className="mt-2 text-xs text-foreground/65">
                            Posted by <strong>{demand.buyer_name}</strong> · Qty:{" "}
                            {demand.quantity_note} ·{" "}
                            {formatFulfillmentLabel(demand.fulfillment)}
                            {demand.needed_by ? ` · Needed by ${demand.needed_by}` : ""}
                          </p>
                        </div>

                        <div className="text-right">
                          {demand.budget && (
                            <>
                              <p className="text-[11px] uppercase tracking-wider text-foreground/60">
                                Budget
                              </p>
                              <p className="text-xl font-bold">
                                {formatListingPrice(demand.budget, demand.region)}
                              </p>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Offers on this demand (visible to demand owner, offering seller, and admin) */}
                      {demandOffers.length > 0 && (
                        <div className="mt-5 space-y-2.5 border-t border-foreground/12 pt-4">
                          <p className="text-xs font-semibold uppercase tracking-wider text-foreground/65">
                            Offers ({demandOffers.length})
                          </p>
                          {demandOffers.map((offer) => (
                            <div
                              key={offer.id}
                              className="flex flex-col gap-2 rounded-2xl border border-foreground/12 bg-background p-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div>
                                <p className="text-sm font-bold">
                                  {offer.seller_name} ·{" "}
                                  {formatListingPrice(offer.price, offer.region)}
                                  <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold uppercase">
                                    {offer.status}
                                  </span>
                                </p>
                                <p className="mt-1 text-xs text-foreground/70">
                                  {[
                                    offer.message,
                                    offer.ready_note && `Ready: ${offer.ready_note}`,
                                    `${offer.contact_app}${offer.contact_handle ? `: ${offer.contact_handle}` : ""}`,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                              </div>

                              <div className="flex items-center gap-2">
                                {isOwner && offer.status === "pending" && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void handleOfferDecision(offer, "accepted")}
                                      className="rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-ink cursor-pointer"
                                    >
                                      Accept
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleOfferDecision(offer, "declined")}
                                      className="rounded-full border border-foreground/20 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                                    >
                                      Decline
                                    </button>
                                  </>
                                )}
                                {offer.seller_id === user.id && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmWithdrawOfferId(offer.id)}
                                    className="text-xs font-semibold text-foreground/60 hover:text-foreground cursor-pointer"
                                  >
                                    Withdraw
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Actions */}
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        {canMakeOffer && demand.status === "open" && !isOwner && (
                          <button
                            type="button"
                            onClick={() => {
                              setOfferingDemandId(
                                offeringDemandId === demand.id ? null : demand.id
                              );
                              setOfferPrice(demand.budget ? String(demand.budget) : "");
                              setOfferApp(demand.region === "KR" ? "KakaoTalk" : "WhatsApp");
                            }}
                            className="rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
                          >
                            {offeringDemandId === demand.id ? "Cancel offer" : "Make an offer"}
                          </button>
                        )}
                        {(isOwner || user.role === "admin") && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDemandId(demand.id)}
                            className="ml-auto text-xs font-semibold text-foreground/60 hover:text-foreground cursor-pointer"
                          >
                            Delete demand
                          </button>
                        )}
                        {user && demand.buyer_id !== user.id && (
                          <span className="ml-auto">
                            <ReportButton userId={user.id} targetType="demand" targetId={demand.id} />
                          </span>
                        )}
                      </div>

                      {/* Seller offer inline form */}
                      {offeringDemandId === demand.id && (
                        <form
                          onSubmit={(e) => void handleSendOffer(e, demand)}
                          className="mt-4 grid gap-3 rounded-2xl border border-accent/35 bg-background p-4 sm:grid-cols-2"
                        >
                          <input
                            type="number"
                            required
                            min="1"
                            value={offerPrice}
                            onChange={(e) => setOfferPrice(e.target.value)}
                            placeholder={`Your offer price (${demand.region === "UK" ? "£" : "₩"})`}
                            className="rounded-xl border border-foreground/20 bg-transparent px-3 py-2 text-sm focus:border-accent focus:outline-none"
                          />
                          <input
                            type="text"
                            value={offerReady}
                            onChange={(e) => setOfferReady(e.target.value)}
                            placeholder="Ready by (e.g. Friday evening)"
                            className="rounded-xl border border-foreground/20 bg-transparent px-3 py-2 text-sm focus:border-accent focus:outline-none"
                          />
                          <select
                            value={offerApp}
                            onChange={(e) => setOfferApp(e.target.value as ListingContactApp)}
                            className="rounded-xl border border-foreground/20 bg-transparent px-3 py-2 text-sm focus:border-accent focus:outline-none"
                          >
                            <option value="WhatsApp">WhatsApp</option>
                            <option value="Telegram">Telegram</option>
                            <option value="KakaoTalk">KakaoTalk</option>
                          </select>
                          <input
                            type="text"
                            value={offerHandle}
                            onChange={(e) => setOfferHandle(e.target.value)}
                            placeholder="Phone or handle"
                            className="rounded-xl border border-foreground/20 bg-transparent px-3 py-2 text-sm focus:border-accent focus:outline-none"
                          />
                          <textarea
                            rows={2}
                            value={offerMessage}
                            onChange={(e) => setOfferMessage(e.target.value)}
                            placeholder="Short message to the buyer..."
                            className="rounded-xl border border-foreground/20 bg-transparent px-3 py-2 text-sm focus:border-accent focus:outline-none sm:col-span-2"
                          />
                          <div className="sm:col-span-2">
                            <button
                              type="submit"
                              disabled={sendingOffer}
                              className="rounded-full bg-accent px-5 py-2 text-xs font-semibold text-accent-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
                            >
                              {sendingOffer ? "Sending..." : "Send offer"}
                            </button>
                          </div>
                        </form>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(confirmDeleteDemandId)}
        title="Delete this demand?"
        message="This will remove your request and any offers attached to it."
        confirmLabel="Delete demand"
        destructive
        onCancel={() => setConfirmDeleteDemandId(null)}
        onConfirm={() => {
          const id = confirmDeleteDemandId;
          setConfirmDeleteDemandId(null);
          if (id) void handleDeleteDemand(id);
        }}
      />
      <ConfirmDialog
        open={Boolean(confirmWithdrawOfferId)}
        title="Withdraw this offer?"
        message="The buyer will no longer see your offer on this demand."
        confirmLabel="Withdraw offer"
        destructive
        onCancel={() => setConfirmWithdrawOfferId(null)}
        onConfirm={() => {
          const id = confirmWithdrawOfferId;
          setConfirmWithdrawOfferId(null);
          if (id) void handleWithdrawOffer(id);
        }}
      />
    </div>
  );
}
