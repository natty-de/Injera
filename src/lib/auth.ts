import type { User } from "@supabase/supabase-js";
import { assetPath } from "./asset.ts";
import { getSupabaseClient } from "./supabase.ts";

export type UserRole = "buyer" | "seller" | "admin";
export type SignupRole = "buyer" | "seller";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  provider: "email" | "google";
  emailVerified: boolean;
}

export const ROLE_META: Record<
  UserRole,
  { label: string; description: string }
> = {
  buyer: {
    label: "Buyer",
    description: "Browse, save items, and order from local sellers.",
  },
  seller: {
    label: "Seller",
    description: "Post injera, spices, or crafts and manage orders.",
  },
  admin: {
    label: "Admin",
    description: "Invite-only role for verifying sellers and moderating.",
  },
};

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validateSignupInput(params: {
  name: string;
  email: string;
  password: string;
}): string | null {
  if (params.name.trim().length < 2) {
    return "Please enter your full name.";
  }
  if (!isValidEmail(params.email)) {
    return "Please enter a valid email address.";
  }
  if (params.password.length < 8) {
    return "Password must be at least 8 characters.";
  }
  return null;
}

function getRedirectUrl(): string {
  if (typeof window === "undefined") return "/verify-email";
  return `${window.location.origin}${assetPath("/verify-email")}`;
}

function normalizeRole(value: unknown): UserRole {
  if (value === "seller" || value === "admin") return value;
  return "buyer";
}

function detectProvider(user: User): "email" | "google" {
  const provider = user.app_metadata?.provider;
  return provider === "google" ? "google" : "email";
}

/**
 * Loads the authoritative profile & role from `public.profiles` (protected by RLS).
 * Never reads role from user-editable `user_metadata`.
 */
async function buildSessionUser(user: User): Promise<SessionUser> {
  const client = getSupabaseClient();
  let fullName =
    (typeof user.user_metadata?.full_name === "string" &&
      user.user_metadata.full_name.trim()) ||
    (typeof user.user_metadata?.name === "string" &&
      user.user_metadata.name.trim()) ||
    (user.email ? user.email.split("@")[0] : "Member");
  let role: UserRole = "buyer";

  if (client) {
    const { data: profile } = await client
      .from("profiles")
      .select("full_name, role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile) {
      if (profile.full_name?.trim()) fullName = profile.full_name.trim();
      role = normalizeRole(profile.role);
    }
  }

  return {
    id: user.id,
    name: fullName,
    email: user.email ?? "",
    role,
    provider: detectProvider(user),
    emailVerified: Boolean(user.email_confirmed_at),
  };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  return buildSessionUser(data.user);
}

export function subscribeToAuthChanges(
  callback: (user: SessionUser | null) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};

  const {
    data: { subscription },
  } = client.auth.onAuthStateChange((_event, session) => {
    if (!session?.user) {
      callback(null);
      return;
    }
    void buildSessionUser(session.user).then(callback);
  });

  return () => {
    subscription.unsubscribe();
  };
}

export async function signUpWithEmail(params: {
  name: string;
  email: string;
  password: string;
  role: SignupRole;
}): Promise<{ ok: true; email: string; needsVerification: boolean } | { ok: false; error: string }> {
  const validationError = validateSignupInput(params);
  if (validationError) return { ok: false, error: validationError };

  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      error: "Supabase is not configured. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    };
  }

  const email = params.email.trim().toLowerCase();
  const safeRole: SignupRole = params.role === "seller" ? "seller" : "buyer";

  const { data, error } = await client.auth.signUp({
    email,
    password: params.password,
    options: {
      emailRedirectTo: getRedirectUrl(),
      data: {
        full_name: params.name.trim(),
        // Server trigger in private.handle_new_user() strictly validates this (never allows admin).
        requested_role: safeRole,
      },
    },
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  // Supabase returns an empty identities array when email confirmation is on and email already exists.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return {
      ok: false,
      error: "An account with this email already exists. Try signing in instead.",
    };
  }

  return {
    ok: true,
    email,
    needsVerification: !data.session,
  };
}

export async function resendVerificationEmail(
  emailInput: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = emailInput.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { error } = await client.auth.resend({
    type: "signup",
    email,
    options: {
      emailRedirectTo: getRedirectUrl(),
    },
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function signInWithEmail(
  emailInput: string,
  password: string
): Promise<
  | { ok: true; user: SessionUser }
  | { ok: false; error: string; needsVerification?: boolean }
> {
  const email = emailInput.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  if (!password) {
    return { ok: false, error: "Please enter your password." };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    const needsVerification = /email not confirmed/i.test(error.message);
    return {
      ok: false,
      needsVerification,
      error: needsVerification
        ? "Please verify your email address from your inbox before signing in."
        : error.message,
    };
  }

  if (!data.user) {
    return { ok: false, error: "Sign-in did not return a user session." };
  }

  const user = await buildSessionUser(data.user);
  return { ok: true, user };
}

export async function signInWithGoogle(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: getRedirectUrl(),
    },
  });

  if (error) {
    if (/provider is not enabled|unsupported provider/i.test(error.message)) {
      return {
        ok: false,
        error:
          "Google sign-in isn't enabled yet in Supabase. Turn it on under Authentication → Providers → Google using your Google Cloud OAuth Client ID.",
      };
    }
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

export async function signOut(): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem("injera-cart-v1");
    } catch {
      // Ignore storage errors.
    }
    window.dispatchEvent(new Event("injera-cart-clear"));
  }
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function requestPasswordReset(
  emailInput: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = emailInput.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const redirectTo =
    typeof window === "undefined"
      ? "/reset-password"
      : `${window.location.origin}${assetPath("/reset-password")}`;

  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function updatePassword(
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (newPassword.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export interface ProfileDetails {
  full_name: string;
  role: UserRole;
  city: string;
  region: "UK" | "KR";
  contact_app: "WhatsApp" | "Telegram" | "KakaoTalk";
  contact_handle: string;
  hasExtendedColumns: boolean;
}

export async function fetchProfileDetails(
  userId: string
): Promise<{ ok: true; profile: ProfileDetails } | { ok: false; error: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const extended = await client
    .from("profiles")
    .select("full_name, role, city, region, contact_app, contact_handle")
    .eq("id", userId)
    .maybeSingle();

  if (!extended.error && extended.data) {
    const d = extended.data as Record<string, unknown>;
    return {
      ok: true,
      profile: {
        full_name: String(d.full_name ?? ""),
        role: normalizeRole(d.role),
        city: String(d.city ?? ""),
        region: d.region === "KR" ? "KR" : "UK",
        contact_app:
          d.contact_app === "Telegram" || d.contact_app === "KakaoTalk"
            ? d.contact_app
            : "WhatsApp",
        contact_handle: String(d.contact_handle ?? ""),
        hasExtendedColumns: true,
      },
    };
  }

  // Graceful fallback before Phase 3 profile columns migration is applied live.
  const basic = await client
    .from("profiles")
    .select("full_name, role")
    .eq("id", userId)
    .maybeSingle();

  if (basic.error || !basic.data) {
    return {
      ok: false,
      error: basic.error?.message ?? extended.error?.message ?? "Could not load profile.",
    };
  }

  return {
    ok: true,
    profile: {
      full_name: String(basic.data.full_name ?? ""),
      role: normalizeRole(basic.data.role),
      city: "",
      region: "UK",
      contact_app: "WhatsApp",
      contact_handle: "",
      hasExtendedColumns: false,
    },
  };
}

export async function updateProfileDetails(
  userId: string,
  input: {
    full_name: string;
    city?: string;
    region?: "UK" | "KR";
    contact_app?: "WhatsApp" | "Telegram" | "KakaoTalk";
    contact_handle?: string;
    includeExtended: boolean;
  }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const fullName = input.full_name.trim();
  if (fullName.length < 2) {
    return { ok: false, error: "Please enter a name (at least 2 characters)." };
  }

  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const patch: Record<string, unknown> = { full_name: fullName };
  if (input.includeExtended) {
    patch.city = (input.city ?? "").trim();
    patch.region = input.region === "KR" ? "KR" : "UK";
    patch.contact_app =
      input.contact_app === "Telegram" || input.contact_app === "KakaoTalk"
        ? input.contact_app
        : "WhatsApp";
    patch.contact_handle = (input.contact_handle ?? "").trim();
  }

  const { error } = await client.from("profiles").update(patch).eq("id", userId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
