"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { InjeraIcon } from "@/components/InjeraLogo";
import {
  getSessionUser,
  ROLE_META,
  subscribeToAuthChanges,
  type SessionUser,
} from "@/lib/auth";

function VerifyEmailContent() {
  const params = useSearchParams();
  const errorDesc = params.get("error_description");

  const [status, setStatus] = useState<"checking" | "verified" | "error">("checking");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (errorDesc) {
      const timer = window.setTimeout(() => {
        setError(errorDesc);
        setStatus("error");
      }, 0);
      return () => window.clearTimeout(timer);
    }

    let settled = false;

    const unsubscribe = subscribeToAuthChanges((sessionUser) => {
      if (sessionUser) {
        settled = true;
        setUser(sessionUser);
        setStatus("verified");
      }
    });

    // Supabase client automatically exchanges PKCE ?code= on load before resolving getUser().
    void getSessionUser().then((sessionUser) => {
      if (settled) return;
      if (sessionUser) {
        settled = true;
        setUser(sessionUser);
        setStatus("verified");
      }
    });

    const fallback = window.setTimeout(() => {
      if (!settled) {
        setError(
          "We couldn't confirm an active session from this link. It may have expired — try signing in or requesting a new verification email."
        );
        setStatus("error");
      }
    }, 3500);

    return () => {
      unsubscribe();
      window.clearTimeout(fallback);
    };
  }, [errorDesc]);

  return (
    <div className="mx-auto w-full max-w-md rounded-[2rem] border border-foreground/15 bg-surface p-8 text-center shadow-lg">
      <div className="mx-auto inline-flex items-center justify-center">
        <InjeraIcon className="h-14 w-14" animated />
      </div>

      {status === "checking" && (
        <>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">
            Completing sign-in...
          </h1>
          <p className="mt-2 text-sm text-foreground/70">
            Confirming your account with Supabase.
          </p>
        </>
      )}

      {status === "verified" && user && (
        <>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">
            You&apos;re verified!
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-foreground/75">
            Welcome to Injera,{" "}
            <span className="font-semibold text-foreground">{user.name}</span>. Your{" "}
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-ink">
              {ROLE_META[user.role].label}
            </span>{" "}
            account ({user.email}) is active and signed in.
          </p>
          <Link
            href="/home"
            className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            Continue to Injera →
          </Link>
        </>
      )}

      {status === "error" && (
        <>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">
            Link couldn&apos;t be verified
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-foreground/75">{error}</p>
          <Link
            href="/login"
            className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            Back to Sign in
          </Link>
        </>
      )}
    </div>
  );
}

export function VerifyEmailClient() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12 text-foreground">
      <Suspense
        fallback={
          <div className="h-64 w-full max-w-md animate-pulse rounded-[2rem] bg-surface" />
        }
      >
        <VerifyEmailContent />
      </Suspense>
    </main>
  );
}
