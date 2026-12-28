"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { InjeraIcon } from "@/components/InjeraLogo";
import { ROLE_META, verifyEmailToken, type SessionUser } from "@/lib/auth";

function VerifyEmailContent() {
  const params = useSearchParams();
  const email = params.get("email") ?? "";
  const token = params.get("token") ?? "";

  const [status, setStatus] = useState<"checking" | "verified" | "error">("checking");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const result = verifyEmailToken(email, token);
      if (result.ok) {
        setUser(result.user);
        setStatus("verified");
      } else {
        setError(result.error);
        setStatus("error");
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [email, token]);

  return (
    <div className="mx-auto w-full max-w-md rounded-[2rem] border border-foreground/15 bg-surface p-8 text-center shadow-lg">
      <div className="mx-auto inline-flex items-center justify-center">
        <InjeraIcon className="h-14 w-14" animated />
      </div>

      {status === "checking" && (
        <>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">
            Verifying your email...
          </h1>
          <p className="mt-2 text-sm text-foreground/70">Just a moment.</p>
        </>
      )}

      {status === "verified" && user && (
        <>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">
            Email verified!
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-foreground/75">
            Welcome to Injera, <span className="font-semibold text-foreground">{user.name}</span>.
            Your{" "}
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-ink">
              {ROLE_META[user.role].label}
            </span>{" "}
            account ({user.email}) is now active and signed in.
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
            Verification failed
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
