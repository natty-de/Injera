"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppHeader } from "@/components/AppHeader";
import { InjeraIcon } from "@/components/InjeraLogo";
import {
  fetchProfileDetails,
  getSessionUser,
  ROLE_META,
  signOut,
  subscribeToAuthChanges,
  updatePassword,
  updateProfileDetails,
  type ProfileDetails,
  type SessionUser,
} from "@/lib/auth";
import { submitSellerApplication } from "@/lib/phase4";

export function AccountClient() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<ProfileDetails | null>(null);
  const [loadError, setLoadError] = useState("");

  const [fullName, setFullName] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState<"UK" | "KR">("UK");
  const [contactApp, setContactApp] = useState<"WhatsApp" | "Telegram" | "KakaoTalk">("WhatsApp");
  const [contactHandle, setContactHandle] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPw, setChangingPw] = useState(false);
  const [pwNotice, setPwNotice] = useState("");
  const [pwError, setPwError] = useState("");

  const [appShopName, setAppShopName] = useState("");
  const [appNote, setAppNote] = useState("");
  const [applying, setApplying] = useState(false);
  const [appNotice, setAppNotice] = useState("");
  const [appError, setAppError] = useState("");

  const loadProfile = useCallback(async (userId: string) => {
    setLoadError("");
    const res = await fetchProfileDetails(userId);
    if (!res.ok) {
      setLoadError(res.error);
      return;
    }
    setProfile(res.profile);
    setFullName(res.profile.full_name);
    setCity(res.profile.city);
    setRegion(res.profile.region);
    setContactApp(res.profile.contact_app);
    setContactHandle(res.profile.contact_handle);
  }, []);

  useEffect(() => {
    let active = true;
    void getSessionUser().then((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u) void loadProfile(u.id);
    });
    const unsub = subscribeToAuthChanges((u) => {
      if (!active) return;
      setUser(u);
      setAuthReady(true);
      if (u) void loadProfile(u.id);
      else setProfile(null);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadProfile]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const res = await updateProfileDetails(user.id, {
        full_name: fullName,
        city,
        region,
        contact_app: contactApp,
        contact_handle: contactHandle,
        includeExtended: Boolean(profile?.hasExtendedColumns),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setNotice("Profile saved!");
      setUser((prev) => (prev ? { ...prev, name: fullName.trim() } : prev));
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwError("");
    setPwNotice("");
    if (newPassword.length < 8) {
      setPwError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("Passwords do not match.");
      return;
    }
    setChangingPw(true);
    try {
      const res = await updatePassword(newPassword);
      if (!res.ok) {
        setPwError(res.error);
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setPwNotice("Password updated!");
    } finally {
      setChangingPw(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {!authReady ? (
          <div className="h-56 animate-pulse rounded-[2rem] bg-surface" />
        ) : !user ? (
          <div className="mx-auto max-w-md rounded-[2rem] border border-foreground/12 bg-surface p-10 text-center">
            <InjeraIcon className="mx-auto h-14 w-14" />
            <h1 className="mt-4 text-2xl font-bold">Sign in to manage your account</h1>
            <Link
              href="/login"
              className="mt-6 inline-flex rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  Account · {ROLE_META[user.role].label}
                </p>
                <h1 className="mt-1 text-3xl font-bold tracking-tight">{user.name}</h1>
                <p className="text-sm text-foreground/65">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="rounded-full border border-foreground/20 px-4 py-2 text-xs font-semibold hover:border-accent cursor-pointer"
              >
                Sign out
              </button>
            </div>

            {loadError && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/12 px-4 py-3 text-sm">
                <span>{loadError}</span>
                <button
                  type="button"
                  onClick={() => void loadProfile(user.id)}
                  className="rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            <form
              onSubmit={handleSaveProfile}
              className="rounded-3xl border border-foreground/12 bg-surface p-6 space-y-4"
            >
              <h2 className="text-lg font-bold">Profile details</h2>
              {profile && !profile.hasExtendedColumns && (
                <p className="rounded-2xl border border-accent/35 bg-accent/10 px-4 py-2.5 text-xs text-foreground/80">
                  Name saving is active now. City, region, and contact fields will unlock once you apply the Phase 3 profile migration (`20261230020000_phase3_profile_fields.sql`).
                </p>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/65">
                  Display name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/65">
                    Region
                  </label>
                  <select
                    disabled={!profile?.hasExtendedColumns}
                    value={region}
                    onChange={(e) => setRegion(e.target.value === "KR" ? "KR" : "UK")}
                    className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm disabled:opacity-55 focus:border-accent focus:outline-none"
                  >
                    <option value="UK">United Kingdom (£)</option>
                    <option value="KR">South Korea (₩)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/65">
                    City
                  </label>
                  <input
                    type="text"
                    disabled={!profile?.hasExtendedColumns}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={region === "KR" ? "Seoul" : "London"}
                    className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm disabled:opacity-55 focus:border-accent focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/65">
                    Contact app
                  </label>
                  <select
                    disabled={!profile?.hasExtendedColumns}
                    value={contactApp}
                    onChange={(e) =>
                      setContactApp(
                        e.target.value as "WhatsApp" | "Telegram" | "KakaoTalk"
                      )
                    }
                    className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm disabled:opacity-55 focus:border-accent focus:outline-none"
                  >
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Telegram">Telegram</option>
                    <option value="KakaoTalk">KakaoTalk</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/65">
                    Contact handle / ID
                  </label>
                  <input
                    type="text"
                    disabled={!profile?.hasExtendedColumns}
                    value={contactHandle}
                    onChange={(e) => setContactHandle(e.target.value)}
                    placeholder="@handle or phone"
                    className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm disabled:opacity-55 focus:border-accent focus:outline-none"
                  />
                </div>
              </div>

              {notice && (
                <p className="rounded-xl border border-accent/40 bg-accent/12 px-3 py-2 text-xs font-semibold">
                  {notice}
                </p>
              )}
              {error && (
                <p className="rounded-xl border border-accent/40 bg-accent/12 px-3 py-2 text-xs font-semibold">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {saving ? "Saving..." : "Save profile"}
              </button>
            </form>

            {user.provider === "email" && (
              <form
                onSubmit={handleChangePassword}
                className="rounded-3xl border border-foreground/12 bg-surface p-6 space-y-4"
              >
                <h2 className="text-lg font-bold">Change password</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/65">
                      New password
                    </label>
                    <input
                      type="password"
                      minLength={8}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-foreground/65">
                      Confirm password
                    </label>
                    <input
                      type="password"
                      minLength={8}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="mt-1.5 w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>
                {pwNotice && (
                  <p className="rounded-xl border border-accent/40 bg-accent/12 px-3 py-2 text-xs font-semibold">
                    {pwNotice}
                  </p>
                )}
                {pwError && (
                  <p className="rounded-xl border border-accent/40 bg-accent/12 px-3 py-2 text-xs font-semibold">
                    {pwError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={changingPw}
                  className="rounded-full border border-foreground/20 bg-background px-6 py-2.5 text-sm font-semibold hover:border-accent disabled:opacity-60 cursor-pointer"
                >
                  {changingPw ? "Updating..." : "Update password"}
                </button>
              </form>
            )}

            {user.role === "buyer" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppError("");
                  setAppNotice("");
                  setApplying(true);
                  void submitSellerApplication(user.id, {
                    shop_name: appShopName,
                    region,
                    city: city || (region === "KR" ? "Seoul" : "London"),
                    contact_app: contactApp,
                    contact_handle: contactHandle,
                    note: appNote,
                  }).then((res) => {
                    setApplying(false);
                    if (!res.ok) setAppError(res.error);
                    else {
                      setAppShopName("");
                      setAppNote("");
                      setAppNotice("Application submitted! An admin will review it shortly.");
                    }
                  });
                }}
                className="rounded-3xl border border-foreground/12 bg-surface p-6 space-y-4"
              >
                <div>
                  <h2 className="text-lg font-bold">Become a seller</h2>
                  <p className="mt-1 text-xs text-foreground/65">
                    Apply to open your own shop. An admin approves seller applications.
                  </p>
                </div>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={appShopName}
                  onChange={(e) => setAppShopName(e.target.value)}
                  placeholder="Proposed shop name"
                  className="w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={appNote}
                  onChange={(e) => setAppNote(e.target.value)}
                  placeholder="What do you plan to sell? (optional)"
                  className="w-full rounded-2xl border border-foreground/20 bg-background px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
                />
                {appNotice && (
                  <p className="rounded-xl border border-accent/40 bg-accent/12 px-3 py-2 text-xs font-semibold">
                    {appNotice}
                  </p>
                )}
                {appError && (
                  <p className="rounded-xl border border-accent/40 bg-accent/12 px-3 py-2 text-xs font-semibold">
                    {appError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={applying}
                  className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {applying ? "Submitting..." : "Submit application"}
                </button>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
