"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminNav } from "@/components/AdminDashboardClient";
import { AppHeader } from "@/components/AppHeader";
import { RoleGate } from "@/components/RoleGate";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import { fetchDemands, type DemandRecord } from "@/lib/demands";
import { fetchActiveListings, type ListingRecord } from "@/lib/listings";
import {
  adminResolveReport,
  adminSetDemandHidden,
  adminSetListingHidden,
  fetchReports,
  type ReportRecord,
} from "@/lib/phase4";

export function AdminModerationClient() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [listings, setListings] = useState<ListingRecord[]>([]);
  const [demands, setDemands] = useState<DemandRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    const [rRes, lRes, dRes] = await Promise.all([
      fetchReports(),
      fetchActiveListings(),
      fetchDemands(),
    ]);
    if (rRes.ok) setReports(rRes.reports);
    else setError(rRes.error);
    if (lRes.ok) setListings(lRes.listings);
    if (dRes.ok) setDemands(dRes.demands);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u?.role === "admin") void loadAll();
    });
    const unsub = subscribeToAuthChanges((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u?.role === "admin") void loadAll();
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadAll]);

  if (!authReady || !user || user.role !== "admin") {
    return (
      <RoleGate
        authReady={authReady}
        user={user}
        allowed={["admin"]}
        title="Admin sign-in required"
        message="Only admins can review reports and hide or restore listings and demands."
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Admin</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Moderation</h1>
        <AdminNav active="moderation" />

        {notice && <p className="mt-5 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-semibold">{notice}</p>}
        {error && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm">
            <span>{error}</span>
            <button type="button" onClick={() => void loadAll()} className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer">Retry</button>
          </div>
        )}

        {loading ? (
          <div className="mt-6 h-48 animate-pulse rounded-3xl bg-surface" />
        ) : (
          <div className="mt-6 space-y-8">
            <section className="rounded-3xl border border-foreground/12 bg-surface p-6">
              <h2 className="text-lg font-bold">Reports ({reports.length})</h2>
              {reports.length === 0 ? (
                <p className="mt-3 text-sm text-foreground/65">No reports submitted.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {reports.map((rep) => (
                    <article key={rep.id} className="rounded-2xl border border-foreground/12 bg-background p-4 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">{rep.target_type} · {rep.target_id.slice(0, 8)}…</span>
                        <span className="rounded-full bg-surface px-3 py-0.5 text-xs font-bold uppercase">{rep.status}</span>
                      </div>
                      <p className="mt-1 text-xs text-foreground/75">{rep.reason}</p>
                      {rep.status === "open" && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void adminResolveReport(rep.id, "resolved").then((r) => {
                                if (!r.ok) setError(r.error);
                                else {
                                  setNotice("Report resolved.");
                                  void loadAll();
                                }
                              })
                            }
                            className="rounded-full bg-accent px-3.5 py-1 text-xs font-semibold text-accent-ink cursor-pointer"
                          >
                            Resolve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void adminResolveReport(rep.id, "dismissed").then((r) => {
                                if (!r.ok) setError(r.error);
                                else {
                                  setNotice("Report dismissed.");
                                  void loadAll();
                                }
                              })
                            }
                            className="rounded-full border border-foreground/20 px-3.5 py-1 text-xs font-semibold cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-foreground/12 bg-surface p-6">
                <h2 className="text-lg font-bold">Active listings ({listings.length})</h2>
                <ul className="mt-3 divide-y divide-foreground/10 text-sm">
                  {listings.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                      <span className="truncate font-semibold">{item.title}</span>
                      <button
                        type="button"
                        onClick={() =>
                          void adminSetListingHidden(item.id, !item.is_hidden, "Moderated").then((r) => {
                            if (!r.ok) setError(r.error);
                            else {
                              setNotice(item.is_hidden ? `Restored ${item.title}` : `Hidden ${item.title}`);
                              void loadAll();
                            }
                          })
                        }
                        className="rounded-full border border-foreground/20 px-3 py-1 text-xs font-semibold cursor-pointer"
                      >
                        {item.is_hidden ? "Restore" : "Hide"}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-3xl border border-foreground/12 bg-surface p-6">
                <h2 className="text-lg font-bold">Demands ({demands.length})</h2>
                <ul className="mt-3 divide-y divide-foreground/10 text-sm">
                  {demands.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 py-2.5">
                      <span className="truncate font-semibold">{d.title}</span>
                      <button
                        type="button"
                        onClick={() =>
                          void adminSetDemandHidden(d.id, !d.is_hidden, "Moderated").then((r) => {
                            if (!r.ok) setError(r.error);
                            else {
                              setNotice(d.is_hidden ? `Restored ${d.title}` : `Hidden ${d.title}`);
                              void loadAll();
                            }
                          })
                        }
                        className="rounded-full border border-foreground/20 px-3 py-1 text-xs font-semibold cursor-pointer"
                      >
                        {d.is_hidden ? "Restore" : "Hide"}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
