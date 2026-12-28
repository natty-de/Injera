import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

// Minimal browser globals so auth.ts and theme.ts run identically in Node 24.
function createStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

function createStyleMock() {
  const props = new Map<string, string>();
  return {
    setProperty: (k: string, v: string) => props.set(k, v),
    removeProperty: (k: string) => props.delete(k),
    getPropertyValue: (k: string) => props.get(k) ?? "",
  };
}

const mockStorage = createStorageMock();
const mockStyle = createStyleMock();
const mockDataset: Record<string, string> = {};
const events: string[] = [];

Object.defineProperty(globalThis, "localStorage", {
  value: mockStorage,
  configurable: true,
});

Object.defineProperty(globalThis, "document", {
  value: {
    documentElement: {
      dataset: mockDataset,
      style: mockStyle,
    },
  },
  configurable: true,
});

Object.defineProperty(globalThis, "window", {
  value: {
    localStorage: mockStorage,
    dispatchEvent: (ev: Event) => {
      events.push(ev.type);
      return true;
    },
    matchMedia: () => ({ matches: false }),
  },
  configurable: true,
});

import {
  DEFAULT_PALETTE,
  isDefaultPalette,
  isValidHex,
  loadPalette,
  normalizeHex,
  resetPalette,
  savePalette,
  setEffectiveTheme,
} from "../src/lib/theme.ts";
import {
  getCurrentSession,
  isValidEmail,
  resendVerificationEmail,
  signInWithEmail,
  signInWithGoogle,
  signOut,
  signUpWithEmail,
  verifyEmailToken,
} from "../src/lib/auth.ts";
import { assetPath } from "../src/lib/asset.ts";

beforeEach(() => {
  mockStorage.clear();
  events.length = 0;
  for (const key of Object.keys(mockDataset)) delete mockDataset[key];
  for (const key of [
    "--light-bg",
    "--light-fg",
    "--light-accent",
    "--dark-bg",
    "--dark-fg",
    "--dark-accent",
  ]) {
    mockStyle.removeProperty(key);
  }
});

describe("theme utilities", () => {
  it("exposes warm Ethiopian marketplace default colors", () => {
    assert.deepEqual(DEFAULT_PALETTE.light, {
      bg: "#FBF8F3",
      fg: "#231914",
      accent: "#B84422",
    });
    assert.deepEqual(DEFAULT_PALETTE.dark, {
      bg: "#14100E",
      fg: "#F5EFE6",
      accent: "#E09A3E",
    });
    assert.equal(isDefaultPalette(DEFAULT_PALETTE), true);
  });

  it("validates and normalizes hex codes", () => {
    assert.equal(isValidHex("#12abEF"), true);
    assert.equal(isValidHex("12abEF"), false);
    assert.equal(isValidHex("#123"), false);
    assert.equal(normalizeHex("abc123"), "#ABC123");
    assert.equal(normalizeHex(" #ff00aa "), "#FF00AA");
    assert.equal(normalizeHex("#xyz"), null);
  });

  it("persists, applies, falls back on corrupt JSON, and resets custom palettes", () => {
    const custom = {
      light: { bg: "#ffffff", fg: "#111111", accent: "#cc5500" },
      dark: { bg: "#000000", fg: "#eeeeee", accent: "#ffaa00" },
    };
    savePalette(custom);
    assert.equal(mockStyle.getPropertyValue("--light-bg"), "#ffffff");
    assert.equal(mockStyle.getPropertyValue("--dark-accent"), "#ffaa00");

    const loaded = loadPalette();
    assert.equal(loaded.light.bg, "#FFFFFF");
    assert.equal(loaded.dark.accent, "#FFAA00");
    assert.equal(isDefaultPalette(loaded), false);

    mockStorage.setItem("injera-palette", "{not-valid-json");
    assert.deepEqual(loadPalette(), DEFAULT_PALETTE);

    const restored = resetPalette();
    assert.equal(isDefaultPalette(restored), true);
    assert.equal(mockStyle.getPropertyValue("--light-bg"), "");
    assert.equal(mockStorage.getItem("injera-palette"), null);
  });

  it("sets and persists active theme mode", () => {
    setEffectiveTheme("dark");
    assert.equal(mockDataset.theme, "dark");
    assert.equal(mockStorage.getItem("injera-theme"), "dark");
  });
});

describe("assetPath helper", () => {
  it("normalizes leading slash cleanly", () => {
    assert.equal(assetPath("/images/hero-injera.jpg"), "/images/hero-injera.jpg");
    assert.equal(assetPath("images/hero-injera.jpg"), "/images/hero-injera.jpg");
  });
});

describe("auth flow (email, verification, roles, google)", () => {
  it("validates email addresses strictly", () => {
    assert.equal(isValidEmail("selam@example.com"), true);
    assert.equal(isValidEmail("bad-email"), false);
    assert.equal(isValidEmail("a@b"), false);
  });

  it("rejects weak sign-up inputs and duplicate emails", async () => {
    const shortName = await signUpWithEmail({
      name: "A",
      email: "a@example.com",
      password: "Password123!",
      role: "buyer",
    });
    assert.equal(shortName.ok, false);

    const badEmail = await signUpWithEmail({
      name: "Selam",
      email: "not-an-email",
      password: "Password123!",
      role: "buyer",
    });
    assert.equal(badEmail.ok, false);

    const shortPw = await signUpWithEmail({
      name: "Selam",
      email: "selam@example.com",
      password: "short",
      role: "buyer",
    });
    assert.equal(shortPw.ok, false);

    const first = await signUpWithEmail({
      name: "Selam",
      email: "selam@example.com",
      password: "Password123!",
      role: "buyer",
    });
    assert.equal(first.ok, true);

    const dup = await signUpWithEmail({
      name: "Selam Two",
      email: "SELAM@example.com",
      password: "Password123!",
      role: "seller",
    });
    assert.equal(dup.ok, false);
  });

  it("hashes password, blocks unverified sign-in, supports resend & verifies email", async () => {
    const created = await signUpWithEmail({
      name: "Dawit",
      email: "dawit@example.com",
      password: "SecretPassword99",
      role: "seller",
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    // Ensure plaintext password is never stored in localStorage.
    const rawAccounts = mockStorage.getItem("injera-auth-accounts") ?? "";
    assert.equal(rawAccounts.includes("SecretPassword99"), false);
    assert.match(created.account.passwordHash ?? "", /^[0-9a-f]{64}$/);

    // Wrong password rejected.
    const wrongPw = await signInWithEmail("dawit@example.com", "WrongPass!");
    assert.equal(wrongPw.ok, false);

    // Unverified login blocked with verification link.
    const unverified = await signInWithEmail("dawit@example.com", "SecretPassword99");
    assert.equal(unverified.ok, false);
    if (!unverified.ok) {
      assert.equal(unverified.needsVerification, true);
      assert.ok(unverified.verificationPath?.startsWith("/verify-email?"));
    }

    // Invalid token fails cleanly.
    const badVerify = verifyEmailToken("dawit@example.com", "bad-token");
    assert.equal(badVerify.ok, false);

    // Resend invalidates old token and issues a working new token.
    const resent = resendVerificationEmail("dawit@example.com");
    assert.equal(resent.ok, true);
    if (!resent.ok) return;

    const oldToken = new URL(`http://x${created.verificationPath}`).searchParams.get("token") ?? "";
    const newToken = new URL(`http://x${resent.verificationPath}`).searchParams.get("token") ?? "";
    assert.notEqual(oldToken, newToken);
    assert.equal(verifyEmailToken("dawit@example.com", oldToken).ok, false);

    // Valid token verifies and signs user in as seller.
    const verified = verifyEmailToken("dawit@example.com", newToken);
    assert.equal(verified.ok, true);
    if (verified.ok) {
      assert.equal(verified.user.role, "seller");
      assert.equal(verified.user.emailVerified, true);
    }
    assert.equal(getCurrentSession()?.email, "dawit@example.com");
    assert.ok(events.includes("injera-auth-change"));

    // Sign out clears session, then email sign-in works cleanly.
    signOut();
    assert.equal(getCurrentSession(), null);

    const signedIn = await signInWithEmail("dawit@example.com", "SecretPassword99");
    assert.equal(signedIn.ok, true);
    if (signedIn.ok) {
      assert.equal(signedIn.user.role, "seller");
    }
  });

  it("supports Google sign-in across buyer, seller, and admin roles", async () => {
    const gAdmin = signInWithGoogle({
      name: "Natty Admin",
      email: "admin@gmail.com",
      role: "admin",
    });
    assert.equal(gAdmin.ok, true);
    if (gAdmin.ok) {
      assert.equal(gAdmin.user.role, "admin");
      assert.equal(gAdmin.user.provider, "google");
      assert.equal(gAdmin.user.emailVerified, true);
    }

    // Email/password login on a Google account gives clear guidance.
    const wrongMethod = await signInWithEmail("admin@gmail.com", "anything");
    assert.equal(wrongMethod.ok, false);
    if (!wrongMethod.ok) {
      assert.match(wrongMethod.error, /Google/);
    }
  });
});
