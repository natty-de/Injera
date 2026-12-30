"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminNav } from "@/components/AdminDashboardClient";
import { AppHeader } from "@/components/AppHeader";
import { RoleGate } from "@/components/RoleGate";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import {
  adminDecideApplication,
  adminSetShopVerified,
  fetchSellerApplications,
  type SellerApplicationRecord,
} from "@/lib/phase4";
import { fetchAllShops, type ShopRecord } from "@/lib/shops";

export function AdminSellersClient() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [apps, setApps] = useState<SellerApplicationRecord[]>([]);
  const [shops, setShops] = useState<ShopRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    const [aRes, sRes] = await Promise.all([fetchSellerApplications(), fetchAllShops()]);
    if (aRes.ok) setApps(aRes.apps);
    else setError(aRes.error);
    if (sRes.ok) setShops(sRes.shops);
    else setError((p) => p || sRes.error);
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
        message="Only admins can approve seller applications and verify shops."
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Admin</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Sellers &amp; Verification</h1>
        <AdminNav active="sellers" />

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
              <h2 className="text-lg font-bold">Seller applications ({apps.length})</h2>
              {apps.length === 0 ? (
                <p className="mt-3 text-sm text-foreground/65">No applications yet.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {apps.map((app) => (
                    <article key={app.id} className="rounded-2xl border border-foreground/12 bg-background p-4 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold">{app.shop_name}</p>
                          <p className="text-xs text-foreground/65">
                            {app.region} · {app.city} · {app.contact_app} {app.contact_handle}
                          </p>
                        </div>
                        <span className="rounded-full bg-surface px-3 py-1 text-xs font-bold uppercase">{app.status}</span>
                      </div>
                      {app.note && <p className="mt-2 text-xs text-foreground/75">{app.note}</p>}
                      {app.status === "pending" && (
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void adminDecideApplication(app.id, "approved").then((r) => {
                                if (!r.ok) setError(r.error);
                                else {
                                  setNotice(`Approved ${app.shop_name}`);
                                  void loadAll();
                                }
                              })
                            }
                            className="rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void adminDecideApplication(app.id, "rejected").then((r) => {
                                if (!r.ok) setError(r.error);
                                else {
                                  setNotice(`Rejected ${app.shop_name}`);
                                  void loadAll();
                                }
                              })
                            }
                            className="rounded-full border border-foreground/20 px-4 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-3xl border border-foreground/12 bg-surface p-6">
              <h2 className="text-lg font-bold">Shops ({shops.length})</h2>
              {shops.length === 0 ? (
                <p className="mt-3 text-sm text-foreground/65">No shops created yet.</p>
              ) : (
                <ul className="mt-4 divide-y divide-foreground/10 text-sm">
                  {shops.map((shop) => {
                    const verified = Boolean(shop.is_verified);
                    return (
                      <li key={shop.owner_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div>
                          <p className="font-bold">
                            {shop.shop_name}{" "}
                            {verified && (
                              <span className="ml-1 rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-ink">
                                Verified
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-foreground/65">{shop.region} · {shop.city}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void adminSetShopVerified(shop.owner_id, !verified).then((r) => {
                              if (!r.ok) setError(r.error);
                              else {
                                setNotice(verified ? `Removed verification from ${shop.shop_name}` : `Verified ${shop.shop_name}`);
                                void loadAll();
                              }
                            })
                          }
                          className="rounded-full border border-foreground/20 bg-background px-4 py-1.5 text-xs font-semibold hover:border-accent cursor-pointer"
                        >
                          {verified ? "Remove badge" : "Verify shop"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
