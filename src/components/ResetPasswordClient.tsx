"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AppHeader } from "@/components/AppHeader";
import { InjeraIcon } from "@/components/InjeraLogo";
import { updatePassword } from "@/lib/auth";

export function ResetPasswordClient() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await updatePassword(password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDone(true);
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
            Choose a new password
          </h1>
          <p className="mt-2 text-center text-sm text-foreground/70">
            Make it at least 8 characters long.
          </p>

          {done ? (
            <div className="mt-6 rounded-2xl border border-accent/40 bg-accent/12 p-4 text-center text-sm">
              <p className="font-semibold">Password updated!</p>
              <Link
                href="/home"
                className="mt-4 inline-flex rounded-full bg-accent px-5 py-2 text-xs font-semibold text-accent-ink"
              >
                Continue to Injera
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                  New password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/70">
                  Confirm new password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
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
                {submitting ? "Updating..." : "Update password"}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
