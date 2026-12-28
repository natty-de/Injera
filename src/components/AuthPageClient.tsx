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
  type UserRole,
} from "@/lib/auth";

type AuthMode = "signin" | "signup";

const ROLE_ORDER: UserRole[] = ["buyer", "seller", "admin"];

export function AuthPageClient() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [role, setRole] = useState<UserRole>("buyer");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  // Email verification step state
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [verificationPath, setVerificationPath] = useState<string | null>(null);

  // Google demo picker state
  const [googleOpen, setGoogleOpen] = useState(false);
  const [googleName, setGoogleName] = useState("");
  const [googleEmail, setGoogleEmail] = useState("");
  const [googleRole, setGoogleRole] = useState<UserRole>("buyer");

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setInfo("");
    setPendingEmail(null);
    setVerificationPath(null);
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
        setPendingEmail(result.account.email);
        setVerificationPath(result.verificationPath);
        setPassword("");
      } else {
        const result = await signInWithEmail(email, password);
        if (!result.ok) {
          setError(result.error);
          if (result.needsVerification && result.verificationPath) {
            setPendingEmail(email.trim().toLowerCase());
            setVerificationPath(result.verificationPath);
          }
          return;
        }
        router.push("/home");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleResend() {
    if (!pendingEmail) return;
    const res = resendVerificationEmail(pendingEmail);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError("");
    setVerificationPath(res.verificationPath);
    setInfo("A fresh verification link has been generated below.");
  }

  function handleGoogleConfirm(event: FormEvent) {
    event.preventDefault();
    setError("");
    const result = signInWithGoogle({
      name: googleName || "Google User",
      email: googleEmail,
      role: googleRole,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push("/home");
  }

  const fullVerifyUrl =
    verificationPath && typeof window !== "undefined"
      ? `${window.location.origin}${assetPath(verificationPath)}`
      : verificationPath;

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
              One account for buyers, sellers, and admins.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#F5EFE6]/82">
              Find fresh injera and spices near you, run your diaspora shop, or
              help keep the community safe.
            </p>
          </div>
        </section>

        {/* Right auth card */}
        <section className="flex flex-col justify-center rounded-[2rem] border border-foreground/12 bg-surface p-6 sm:p-10 lg:col-span-7">
          {pendingEmail && verificationPath ? (
            /* Check your email verification state */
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
                Verify your email
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-foreground/75">
                We created a verification link for{" "}
                <span className="font-semibold text-foreground">{pendingEmail}</span>.
                Click the link from your email to activate your account and sign in.
              </p>

              {/* Honest demo preview link */}
              <div className="mt-6 rounded-2xl border border-foreground/15 bg-background p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
                  Demo inbox preview
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-foreground/70">
                  Real email sending isn&apos;t connected yet — click the button below
                  to simulate opening the verification link sent to your inbox.
                </p>
                <Link
                  href={verificationPath}
                  className="mt-4 inline-flex w-full items-center justify-center rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
                >
                  Click verification link →
                </Link>
                {fullVerifyUrl && (
                  <p className="mt-2.5 break-all font-mono text-[10px] text-foreground/55">
                    {fullVerifyUrl}
                  </p>
                )}
              </div>

              {info && (
                <p className="mt-4 text-xs font-semibold text-accent">{info}</p>
              )}
              {error && (
                <p className="mt-4 text-xs font-semibold text-accent">{error}</p>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
                <button
                  type="button"
                  onClick={handleResend}
                  className="font-semibold underline underline-offset-4 hover:opacity-75 cursor-pointer"
                >
                  Resend verification link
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
              {/* Heading */}
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {mode === "signin" ? "Welcome back" : "Create your account"}
              </h1>
              <p className="mt-1.5 text-sm text-foreground/70">
                {mode === "signin"
                  ? "Sign in with Google or your email address."
                  : "Pick your role, enter your details, and verify your email."}
              </p>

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

              {/* Google sign-in button */}
              <button
                type="button"
                onClick={() => {
                  setGoogleOpen((prev) => !prev);
                  setError("");
                }}
                className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-full border border-foreground/20 bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-accent cursor-pointer"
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
                Continue with Google
              </button>

              {/* Inline Google demo flow */}
              {googleOpen && (
                <form
                  onSubmit={handleGoogleConfirm}
                  className="mt-3 space-y-3 rounded-2xl border border-foreground/15 bg-background p-4"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                    Google Sign-In (Demo)
                  </p>
                  <p className="text-xs text-foreground/70">
                    Connect a Google OAuth client ID in the backend phase to use live
                    pop-ups. For now, test with any Google email and role:
                  </p>
                  <input
                    type="text"
                    value={googleName}
                    onChange={(e) => setGoogleName(e.target.value)}
                    placeholder="Display name (e.g. Natty)"
                    className="w-full rounded-xl border border-foreground/20 bg-transparent px-3 py-2 text-sm focus:border-accent focus:outline-none"
                  />
                  <input
                    type="email"
                    required
                    value={googleEmail}
                    onChange={(e) => setGoogleEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    className="w-full rounded-xl border border-foreground/20 bg-transparent px-3 py-2 text-sm focus:border-accent focus:outline-none"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {ROLE_ORDER.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setGoogleRole(r)}
                        className={`rounded-xl border px-2 py-1.5 text-xs font-semibold cursor-pointer ${
                          googleRole === r
                            ? "border-accent bg-accent text-accent-ink"
                            : "border-foreground/15 text-foreground/75 hover:border-foreground/40"
                        }`}
                      >
                        {ROLE_META[r].label}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setGoogleOpen(false)}
                      className="rounded-full px-3 py-1.5 text-xs font-semibold text-foreground/70 hover:text-foreground cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
                    >
                      Continue
                    </button>
                  </div>
                </form>
              )}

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
                    {/* Role selector (Buyer, Seller, Admin) */}
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-foreground/70">
                        Account type
                      </p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-3">
                        {ROLE_ORDER.map((r) => {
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
                      {role === "admin" && (
                        <p className="mt-2 text-[11px] text-foreground/65">
                          Note: Admin sign-up is open for testing here; in production,
                          Admin accounts will be invite-only.
                        </p>
                      )}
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
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold uppercase tracking-wider text-foreground/70"
                  >
                    Password
                  </label>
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
                Demo auth stored locally in your browser (SHA-256 hashed passwords).
                Ready to wire to real Google OAuth &amp; email verification in the
                backend phase.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
