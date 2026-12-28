"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  getSessionUser,
  ROLE_META,
  signOut,
  subscribeToAuthChanges,
  type SessionUser,
} from "@/lib/auth";

export function HeaderAuthLink() {
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    let active = true;

    void getSessionUser().then((sessionUser) => {
      if (active) setUser(sessionUser);
    });

    const unsubscribe = subscribeToAuthChanges((sessionUser) => {
      if (active) setUser(sessionUser);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (user) {
    const canSell = user.role === "seller" || user.role === "admin";
    return (
      <div className="flex items-center gap-2">
        {canSell && (
          <Link
            href="/seller"
            className="hidden items-center rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 sm:inline-flex"
          >
            Seller Studio
          </Link>
        )}
        <span className="inline-flex items-center gap-2 rounded-full border border-foreground/15 bg-surface px-3 py-1.5 text-xs font-semibold text-foreground">
          <span className="max-w-[110px] truncate">{user.name}</span>
          <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-[10px] font-bold text-foreground">
            {ROLE_META[user.role].label}
          </span>
        </span>
        <button
          type="button"
          onClick={() => void signOut()}
          className="rounded-full border border-foreground/20 px-3 py-1.5 text-xs font-semibold text-foreground/80 transition-colors hover:border-accent hover:text-foreground cursor-pointer"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <Link
      href="/login"
      className="inline-flex items-center rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
    >
      Sign in
    </Link>
  );
}
