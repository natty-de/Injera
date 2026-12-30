"use client";

import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { InjeraIcon } from "@/components/InjeraLogo";
import type { SessionUser, UserRole } from "@/lib/auth";

export function RoleGate({
  authReady,
  user,
  allowed,
  title,
  message,
}: {
  authReady: boolean;
  user: SessionUser | null;
  allowed: UserRole[];
  title: string;
  message: string;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-12">
        {!authReady ? (
          <div className="h-56 w-full animate-pulse rounded-[2rem] bg-surface" />
        ) : (
          <div className="w-full rounded-[2rem] border border-foreground/12 bg-surface p-10 text-center">
            <InjeraIcon className="mx-auto h-14 w-14" />
            <h1 className="mt-4 text-2xl font-bold tracking-tight">
              {!user ? title : `Restricted (${allowed.join(" / ")})`}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-foreground/72">
              {message}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {!user ? (
                <Link
                  href="/login"
                  className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90"
                >
                  Sign in
                </Link>
              ) : (
                <Link
                  href="/home"
                  className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90"
                >
                  Back to Home
                </Link>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
