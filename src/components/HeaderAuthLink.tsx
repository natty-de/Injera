"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getCurrentSession, ROLE_META, signOut, type SessionUser } from "@/lib/auth";

export function HeaderAuthLink() {
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    const sync = () => setUser(getCurrentSession());
    const init = window.setTimeout(sync, 0);
    window.addEventListener("injera-auth-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.clearTimeout(init);
      window.removeEventListener("injera-auth-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (user) {
    return (
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-foreground/15 bg-surface px-3 py-1.5 text-xs font-semibold text-foreground">
          <span className="max-w-[110px] truncate">{user.name}</span>
          <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-ink">
            {ROLE_META[user.role].label}
          </span>
        </span>
        <button
          type="button"
          onClick={signOut}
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
