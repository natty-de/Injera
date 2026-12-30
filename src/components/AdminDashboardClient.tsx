"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { RoleGate } from "@/components/RoleGate";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import {
  adminGetCounts,
  fetchAdminAuditLog,
  type AdminAuditRow,
  type AdminCounts,
} from "@/lib/phase4";

export function AdminNav({ active }: { active: "overview" | "sellers" | "moderation" | "users" }) {
  const linkClass = (k: typeof active) =>
    `rounded-full px-4 py-1.5 text-xs font-semibold ${
      active === k
        ? "bg-foreground text-background"
        : "border border-foreground/15 bg-surface text-foreground/75 hover:border-accent"
    }`;
  return (
    <nav className="mt-4 flex flex-wrap gap-2">
      <Link href="/admin" className={linkClass("overview")}>Overview &amp; Log</Link>
      <Link href="/admin/sellers" className={linkClass("sellers")}>Sellers</Link>
      <Link href="/admin/moderation" className={linkClass("moderation")}>Moderation</Link>
      <Link href="/admin/users" className={linkClass("users")}>Users</Link>
    </nav>
  );
}

export function AdminDashboardClient() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [counts, setCounts] = useState<AdminCounts | null>(null);
  const [audit, setAudit] = useState<AdminAuditRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    const [cRes, aRes] = await Promise.all([adminGetCounts(), fetchAdminAuditLog()]);
    if (cRes.ok) setCounts(cRes.counts);
    else setError(cRes.error);
    if (aRes.ok) setAudit(aRes.rows);
    else setError((p) => p || aRes.error);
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
        message="This console is restricted to invite-only Injera administrators."
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Admin</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Admin Console</h1>
        <AdminNav active="overview" />

        {error && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm">
            <span>{error}</span>
            <button type="button" onClick={() => void loadAll()} className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer">
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="mt-6 h-48 animate-pulse rounded-3xl bg-surface" />
        ) : counts ? (
          <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-3xl border border-foreground/12 bg-surface p-5">
              <p className="text-xs text-foreground/60">Users</p>
              <p className="mt-1 text-3xl font-bold">{counts.users}</p>
              <p className="text-xs text-foreground/60">{counts.buyers} buyers · {counts.sellers} sellers · {counts.suspended_users} suspended</p>
            </div>
            <div className="rounded-3xl border border-foreground/12 bg-surface p-5">
              <p className="text-xs text-foreground/60">Listings</p>
              <p className="mt-1 text-3xl font-bold">{counts.active_listings}</p>
              <p className="text-xs text-foreground/60">{counts.hidden_listings} hidden</p>
            </div>
            <div className="rounded-3xl border border-foreground/12 bg-surface p-5">
              <p className="text-xs text-foreground/60">Orders</p>
              <p className="mt-1 text-3xl font-bold">{counts.orders}</p>
              <p className="text-xs text-foreground/60">{counts.pending_orders} pending</p>
            </div>
            <div className="rounded-3xl border border-foreground/12 bg-surface p-5">
              <p className="text-xs text-foreground/60">Needs review</p>
              <p className="mt-1 text-3xl font-bold text-accent">{counts.open_reports + counts.pending_applications}</p>
              <p className="text-xs text-foreground/60">{counts.open_reports} reports · {counts.pending_applications} applications</p>
            </div>
          </section>
        ) : null}

        <section className="mt-8 rounded-3xl border border-foreground/12 bg-surface p-6">
          <h2 className="text-lg font-bold">Action log</h2>
          {audit.length === 0 ? (
            <p className="mt-3 text-sm text-foreground/65">No admin actions recorded yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-foreground/10 text-xs">
              {audit.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-bold text-accent">{row.action}</span>{" "}
                    <span className="text-foreground/75">on {row.target_type} ({row.target_id.slice(0, 8)}…)</span>
                  </div>
                  <span className="text-foreground/55">{new Date(row.created_at).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
