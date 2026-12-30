"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminNav } from "@/components/AdminDashboardClient";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RoleGate } from "@/components/RoleGate";
import { getSessionUser, subscribeToAuthChanges, type SessionUser } from "@/lib/auth";
import { adminListUsers, adminSetUserSuspended, type AdminUserRow } from "@/lib/phase4";

export function AdminUsersClient() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [suspendTarget, setSuspendTarget] = useState<AdminUserRow | null>(null);

  const loadUsers = useCallback(async (q = "") => {
    setLoading(true);
    setError("");
    const res = await adminListUsers(q);
    if (res.ok) setUsers(res.users);
    else setError(res.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u?.role === "admin") void loadUsers("");
    });
    const unsub = subscribeToAuthChanges((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u?.role === "admin") void loadUsers("");
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadUsers]);

  if (!authReady || !user || user.role !== "admin") {
    return (
      <RoleGate
        authReady={authReady}
        user={user}
        allowed={["admin"]}
        title="Admin sign-in required"
        message="Only admins can search and suspend accounts."
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Admin</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Users</h1>
        <AdminNav active="users" />

        <div className="mt-6 flex flex-wrap gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, city, or role..."
            className="flex-1 rounded-full border border-foreground/20 bg-surface px-4 py-2 text-sm focus:border-accent focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void loadUsers(search)}
            className="rounded-full bg-accent px-5 py-2 text-xs font-semibold text-accent-ink cursor-pointer"
          >
            Search
          </button>
        </div>

        {notice && <p className="mt-5 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm font-semibold">{notice}</p>}
        {error && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm">
            <span>{error}</span>
            <button type="button" onClick={() => void loadUsers(search)} className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer">Retry</button>
          </div>
        )}

        {loading ? (
          <div className="mt-6 h-48 animate-pulse rounded-3xl bg-surface" />
        ) : (
          <ul className="mt-6 divide-y divide-foreground/10 rounded-3xl border border-foreground/12 bg-surface px-6 text-sm">
            {users.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="font-bold">
                    {row.full_name}{" "}
                    <span className="ml-1 rounded-full bg-background px-2 py-0.5 text-[10px] font-bold uppercase">
                      {row.role}
                    </span>
                    {row.is_suspended && (
                      <span className="ml-1 rounded-full bg-foreground px-2 py-0.5 text-[10px] font-bold text-background">
                        Suspended
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-foreground/65">
                    {row.region} {row.city ? `· ${row.city}` : ""} · Joined{" "}
                    {new Date(row.created_at).toLocaleDateString()}
                  </p>
                </div>
                {row.id !== user.id && (
                  <button
                    type="button"
                    onClick={() => setSuspendTarget(row)}
                    className="rounded-full border border-foreground/20 bg-background px-4 py-1.5 text-xs font-semibold hover:border-accent cursor-pointer"
                  >
                    {row.is_suspended ? "Unsuspend" : "Suspend"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(suspendTarget)}
        title={suspendTarget?.is_suspended ? "Unsuspend this user?" : "Suspend this user?"}
        message={
          suspendTarget?.is_suspended
            ? `Restore full marketplace access for ${suspendTarget.full_name}?`
            : `Block ${suspendTarget?.full_name} from ordering, listing, posting demands, and making offers?`
        }
        confirmLabel={suspendTarget?.is_suspended ? "Unsuspend" : "Suspend"}
        destructive={!suspendTarget?.is_suspended}
        onCancel={() => setSuspendTarget(null)}
        onConfirm={() => {
          const target = suspendTarget;
          setSuspendTarget(null);
          if (!target) return;
          void adminSetUserSuspended(target.id, !target.is_suspended, "Admin console action").then((r) => {
            if (!r.ok) setError(r.error);
            else {
              setNotice(target.is_suspended ? `Unsuspended ${target.full_name}` : `Suspended ${target.full_name}`);
              void loadUsers(search);
            }
          });
        }}
      />
    </div>
  );
}
