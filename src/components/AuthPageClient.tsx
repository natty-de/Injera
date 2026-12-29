"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { InjeraIcon } from "@/components/InjeraLogo";
import { assetPath } from "@/lib/asset";
import {
  resendVerificationEmail,
  ROLE_META,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  type SignupRole,
} from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase";

type AuthMode = "signin" | "signup";

const SIGNUP_ROLES: SignupRole[] = ["buyer", "seller"];

export function AuthPageClient() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [role, setRole] = useState<SignupRole>("buyer");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setInfo("");
    setPendingEmail(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setInfo("");
    setSubmitting(true);

    try {
      if (mode === "signup") {
        const result = await signUpWithEmail({
          name,
          email,
          password,
          role,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        if (result.needsVerification) {
          setPendingEmail(result.email);
          setPassword("");
        } else {
          router.push("/home");
        }
      } else {
        const result = await signInWithEmail(email, password);
        if (!result.ok) {
          setError(result.error);
          if (result.needsVerification) {
            setPendingEmail(email.trim().toLowerCase());
          }
          return;
        }
        router.push("/home");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!pendingEmail) return;
    setResending(true);
    setError("");
    setInfo("");
    try {
      const res = await resendVerificationEmail(pendingEmail);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setInfo("Verification email sent! Please check your inbox and spam folder.");
    } finally {
      setResending(false);
    }
  }

  async function handleGoogle() {
    setError("");
    setInfo("");
    setGoogleLoading(true);
    try {
      const result = await signInWithGoogle();
      if (!result.ok) {
        setError(result.error);
      }
      // On success, browser redirects to Google OAuth consent screen.
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Minimal header — leaves space for the top-right Settings icon */}
      <header className="mx-auto flex h-18 max-w-6xl items-center justify-between pl-5 pr-20 sm:pl-8">
        <Link href="/home" className="inline-flex items-center gap-2.5">
          <InjeraIcon className="h-8 w-8" />
          <span className="text-xl font-semibold tracking-tight">Injera</span>
        </Link>
        <Link
          href="/home"
          className="text-sm font-medium text-foreground/75 transition-colors hover:text-foreground"
        >
          ← Back to home
        </Link>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 pb-16 pt-4 sm:px-6 lg:grid-cols-12 lg:items-stretch lg:pt-8">
        {/* Left editorial photo panel */}
        <section className="relative hidden min-h-[560px] overflow-hidden rounded-[2rem] border border-foreground/12 lg:col-span-5 lg:flex lg:flex-col lg:justify-end">
          <Image
            src={assetPath("/images/cat-traditional.jpg")}
            alt="Traditional Ethiopian jebena coffee pot, sini cups, and handwoven netela"
            fill
            priority
            sizes="42vw"
            className="object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#14100E]/90 via-[#14100E]/35 to-transparent"
          />
          <div className="relative z-10 p-10 text-[#F5EFE6]">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E09A3E]">
              UK · South Korea
            </p>
            <h2 className="mt-2 text-3xl font-bold leading-tight tracking-tight">
              One trusted account for Injera.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#F5EFE6]/82">
              Shop fresh injera and spices near you or run your local diaspora
              storefront with verified email login.
            </p>
          </div>
        </section>

        {/* Right auth card */}
        <section className="flex flex-col justify-center rounded-[2rem] border border-foreground/12 bg-surface p-6 sm:p-10 lg:col-span-7">
          {pendingEmail ? (
            /* Real "Check your inbox" verification state */
            <div className="mx-auto w-full max-w-md py-4">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-accent/20 text-accent">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-6 w-6"
                  aria-hidden="true"
                >
                  <rect width="20" height="16" x="2" y="4" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
              </div>

              <h1 className="mt-5 text-2xl font-bold tracking-tight sm:text-3xl">
                Check your email
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-foreground/75">
                We sent a real verification link to{" "}
                <span className="font-semibold text-foreground">{pendingEmail}</span>.
                Open that email and click the link to activate your account.
              </p>

              <div className="mt-6 rounded-2xl border border-foreground/15 bg-background p-4 text-xs leading-relaxed text-foreground/70">
                <p className="font-semibold text-foreground">Didn&apos;t see it?</p>
                <p className="mt-1">
                  Check your spam or promotions folder, or wait a minute and resend
                  the verification email below.
                </p>
              </div>

              {info && (
                <p className="mt-4 rounded-xl bg-accent/15 px-3.5 py-2 text-xs font-semibold text-foreground">
                  {info}
                </p>
              )}
              {error && (
                <p className="mt-4 rounded-xl border border-accent/40 bg-accent/12 px-3.5 py-2 text-xs font-semibold text-foreground">
                  {error}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResend}
                  className="font-semibold underline underline-offset-4 hover:opacity-75 disabled:opacity-50 cursor-pointer"
                >
                  {resending ? "Sending..." : "Resend verification email"}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="text-foreground/70 hover:text-foreground cursor-pointer"
                >
                  Back to Sign in
                </button>
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-md">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {mode === "signin" ? "Welcome back" : "Create your account"}
              </h1>
              <p className="mt-1.5 text-sm text-foreground/70">
                {mode === "signin"
                  ? "Sign in with Google or your verified email address."
                  : "Choose Buyer or Seller, then verify your email to get started."}
              </p>

              {!isSupabaseConfigured && (
                <p className="mt-4 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-2.5 text-xs font-semibold text-foreground">
                  Supabase env keys are missing. Add `NEXT_PUBLIC_SUPABASE_URL` and
                  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to `.env.local`.
                </p>
              )}

              {/* Sign in / Sign up tabs */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="mt-6 grid grid-cols-2 rounded-full border border-foreground/15 bg-background p-1 text-sm font-semibold"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signin"}
                  onClick={() => switchMode("signin")}
                  className={`rounded-full py-2 transition-colors cursor-pointer ${
                    mode === "signin"
                      ? "bg-foreground text-background"
                      : "text-foreground/70 hover:text-foreground"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signup"}
                  onClick={() => switchMode("signup")}
                  className={`rounded-full py-2 transition-colors cursor-pointer ${
                    mode === "signup"
                      ? "bg-foreground text-background"
                      : "text-foreground/70 hover:text-foreground"
                  }`}
                >
                  Sign up
                </button>
              </div>

              {/* Real Google OAuth button */}
              <button
                type="button"
                disabled={googleLoading}
                onClick={handleGoogle}
                className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-full border border-foreground/20 bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-accent disabled:opacity-60 cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                {googleLoading ? "Connecting to Google..." : "Continue with Google"}
              </button>

              {/* Divider */}
              <div className="my-5 flex items-center gap-3 text-xs text-foreground/55">
                <span className="h-px flex-1 bg-foreground/15" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-foreground/15" />
              </div>

              {/* Email / Password Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "signup" && (
                  <>
                    {/* Role selector (Buyer or Seller; Admin is invite-only server-side) */}
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Account type
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-2.5">
                        {SIGNUP_ROLES.map((r) => {
                          const active = role === r;
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setRole(r)}
                              aria-pressed={active}
                              className={`rounded-2xl border p-3 text-left transition-colors cursor-pointer ${
                                active
                                  ? "border-accent bg-accent/15"
                                  : "border-foreground/15 bg-background hover:border-foreground/35"
                              }`}
                            >
                              <p className="text-xs font-bold text-foreground">
                                {ROLE_META[r].label}
                              </p>
                              <p className="mt-1 text-[11px] leading-snug text-foreground/65">
                                {ROLE_META[r].description}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-2 text-[11px] text-foreground/60">
                        Admin accounts are invite-only and assigned on the server.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="auth-name"
                        className="block text-xs font-semibold uppercase tracking-wider text-foreground/70"
                      >
                        Full name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                        className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-foreground/70"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-semibold uppercase tracking-wider text-foreground/70"
                    >
                      Password
                    </label>
                    {mode === "signin" && (
                      <Link
                        href="/forgot-password"
                        className="text-xs font-semibold text-accent underline-offset-4 hover:underline"
                      >
                        Forgot password?
                      </Link>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center rounded-2xl border border-foreground/20 bg-background pr-2 focus-within:border-accent">
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={mode === "signup" ? 8 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === "signup" ? "At least 8 characters" : "Your password"
                      }
                      className="w-full bg-transparent px-4 py-2.5 text-sm focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold text-foreground/70 hover:text-foreground cursor-pointer"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                {error && (
                  <p className="rounded-2xl border border-accent/40 bg-accent/12 px-4 py-2.5 text-xs font-semibold text-foreground">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? "Please wait..."
                    : mode === "signin"
                      ? "Sign in"
                      : `Create ${ROLE_META[role].label} account`}
                </button>
              </form>

              <p className="mt-5 text-center text-[11px] leading-relaxed text-foreground/55">
                Secured by Supabase Auth. Roles are enforced by Postgres Row-Level
                Security on the server.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
