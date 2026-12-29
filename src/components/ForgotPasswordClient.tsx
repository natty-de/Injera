"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AppHeader } from "@/components/AppHeader";
import { InjeraIcon } from "@/components/InjeraLogo";
import { requestPasswordReset } from "@/lib/auth";

export function ForgotPasswordClient() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await requestPasswordReset(email);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
        <div className="w-full rounded-[2rem] border border-foreground/12 bg-surface p-8 shadow-sm">
          <div className="flex justify-center">
            <InjeraIcon className="h-12 w-12" />
          </div>
          <h1 className="mt-4 text-center text-2xl font-bold tracking-tight">
            Reset your password
          </h1>
          <p className="mt-2 text-center text-sm text-foreground/70">
            Enter the email tied to your Injera account and we&apos;ll send a reset link.
          </p>

          {sent ? (
            <div className="mt-6 rounded-2xl border border-accent/40 bg-accent/12 p-4 text-center text-sm">
              <p className="font-semibold">Reset link sent!</p>
              <p className="mt-1 text-foreground/75">
                Check <span className="font-semibold">{email}</span> (and spam folder).
              </p>
              <Link
                href="/login"
                className="mt-4 inline-flex rounded-full bg-accent px-5 py-2 text-xs font-semibold text-accent-ink"
              >
                Back to Sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                  Email address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                />
              </div>
              {error && (
                <p className="rounded-xl border border-accent/40 bg-accent/12 px-3 py-2 text-xs font-semibold">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-accent py-3 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Sending link..." : "Send reset link"}
              </button>
              <p className="text-center text-xs text-foreground/65">
                <Link href="/login" className="underline underline-offset-4 hover:text-foreground">
                  Back to Sign in
                </Link>
              </p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
