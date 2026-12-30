import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

// Minimal browser globals so theme.ts runs identically in Node 24.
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
import { assetPath } from "../src/lib/asset.ts";
import { isValidEmail, ROLE_META, validateSignupInput } from "../src/lib/auth.ts";
import {
  formatFulfillmentLabel,
  formatListingPrice,
  getAllowedHandoverOptions,
  getCategoryLabel,
  validateListingInput,
} from "../src/lib/listings.ts";
import { ORDER_STATUS_META, PAYMENT_METHOD_META } from "../src/lib/orders.ts";
import { buildContactLink } from "../src/lib/contact.ts";
import { friendlyPhase4Error, isMissingPhase4Schema } from "../src/lib/phase4.ts";

beforeEach(() => {
  mockStorage.clear();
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

describe("auth validation & role metadata", () => {
  it("validates email addresses strictly", () => {
    assert.equal(isValidEmail("selam@example.com"), true);
    assert.equal(isValidEmail("bad-email"), false);
    assert.equal(isValidEmail("a@b"), false);
  });

  it("validates signup name, email, and password length", () => {
    assert.ok(
      validateSignupInput({
        name: "A",
        email: "selam@example.com",
        password: "Password123!",
      })
    );
    assert.ok(
      validateSignupInput({
        name: "Selam",
        email: "bad-email",
        password: "Password123!",
      })
    );
    assert.ok(
      validateSignupInput({
        name: "Selam",
        email: "selam@example.com",
        password: "short",
      })
    );
    assert.equal(
      validateSignupInput({
        name: "Selam",
        email: "selam@example.com",
        password: "Password123!",
      }),
      null
    );
  });

  it("defines buyer, seller, and invite-only admin metadata", () => {
    assert.equal(ROLE_META.buyer.label, "Buyer");
    assert.equal(ROLE_META.seller.label, "Seller");
    assert.equal(ROLE_META.admin.label, "Admin");
    assert.match(ROLE_META.admin.description, /invite-only/i);
  });
});

describe("listing helpers & validation", () => {
  it("formats UK GBP and South Korea KRW prices cleanly", () => {
    assert.equal(formatListingPrice(12, "UK"), "£12");
    assert.equal(formatListingPrice(14.5, "UK"), "£14.50");
    assert.equal(formatListingPrice(18000, "KR"), "₩18,000");
  });

  it("formats category and fulfillment labels", () => {
    assert.equal(getCategoryLabel("food-spices"), "Food & Spices");
    assert.equal(getCategoryLabel("traditional-goods"), "Traditional Goods");
    assert.equal(getCategoryLabel("mix"), "Mix & Gift Boxes");
    assert.equal(formatFulfillmentLabel("pickup"), "Pickup only");
    assert.equal(formatFulfillmentLabel("delivery"), "Delivery only");
    assert.equal(formatFulfillmentLabel("both"), "Pickup & Delivery");
  });

  it("computes allowed handover option intersection for a seller cart", () => {
    assert.deepEqual(getAllowedHandoverOptions(["both", "both"]), ["pickup", "delivery"]);
    assert.deepEqual(getAllowedHandoverOptions(["pickup", "both"]), ["pickup"]);
    assert.deepEqual(getAllowedHandoverOptions(["delivery", "both"]), ["delivery"]);
    assert.deepEqual(getAllowedHandoverOptions(["pickup", "delivery"]), []);
    assert.deepEqual(getAllowedHandoverOptions([]), ["pickup", "delivery"]);
  });

  it("validates required listing fields strictly", () => {
    const valid = {
      title: "Fresh Teff Injera",
      description: "Baked Friday morning.",
      category: "food-spices" as const,
      region: "UK" as const,
      city: "London",
      neighborhood: "Peckham",
      price: 12,
      unit: "pack of 10",
      stock_qty: 10,
      max_per_buyer: 50,
      sku: "INJ-01",
      origin: "Ethiopia",
      ingredients: "Teff flour, water",
      freshness_note: "Best within 3 days",
      fulfillment: "both" as const,
      schedule: "Fridays",
      contact_app: "WhatsApp" as const,
      contact_handle: "@selam",
      image_url: null,
      status: "active" as const,
    };
    assert.equal(validateListingInput(valid), null);
    assert.ok(validateListingInput({ ...valid, title: "A" }));
    assert.ok(validateListingInput({ ...valid, city: "" }));
    assert.ok(validateListingInput({ ...valid, price: 0 }));
    assert.ok(validateListingInput({ ...valid, stock_qty: -1 }));
    assert.ok(validateListingInput({ ...valid, stock_qty: 1.5 }));
    assert.equal(validateListingInput({ ...valid, max_per_buyer: 1 }), null);
    assert.equal(validateListingInput({ ...valid, max_per_buyer: 50 }), null);
    assert.equal(validateListingInput({ ...valid, max_per_buyer: 100 }), null);
    assert.ok(validateListingInput({ ...valid, max_per_buyer: 0 }));
    assert.ok(validateListingInput({ ...valid, max_per_buyer: 101 }));
    assert.ok(validateListingInput({ ...valid, max_per_buyer: 2.5 }));
    assert.ok(validateListingInput({ ...valid, unit: "" }));
  });
});

describe("order metadata", () => {
  it("exposes clear payment method and order status labels", () => {
    assert.equal(PAYMENT_METHOD_META["bank-transfer"].label, "Bank transfer");
    assert.equal(PAYMENT_METHOD_META["cash-on-pickup"].label, "Cash on pickup");
    assert.equal(PAYMENT_METHOD_META["card-demo"].label, "Card (coming soon)");
    assert.equal(ORDER_STATUS_META.pending, "Pending");
    assert.equal(ORDER_STATUS_META.confirmed, "Confirmed");
    assert.equal(ORDER_STATUS_META.ready, "Ready");
    assert.equal(ORDER_STATUS_META.completed, "Completed");
    assert.equal(ORDER_STATUS_META.cancelled, "Cancelled");
  });
});

describe("contact link helper", () => {
  it("builds safe WhatsApp and Telegram prefill links and returns null for KakaoTalk", () => {
    const wa = buildContactLink("WhatsApp", "+44 7700 900123", "Hello Injera!");
    assert.equal(wa, "https://wa.me/447700900123?text=Hello%20Injera!");
    const tg = buildContactLink("Telegram", "@injera_uk", "Hi!");
    assert.equal(tg, "https://t.me/injera_uk?text=Hi!");
    assert.equal(buildContactLink("KakaoTalk", "injera_kr", "Hi"), null);
  });
});

describe("phase 4 schema guard", () => {
  it("detects unapplied migration errors cleanly without crashing", () => {
    assert.equal(isMissingPhase4Schema("Could not find the table 'public.saved_items' in the schema cache"), true);
    assert.equal(isMissingPhase4Schema("function public.admin_get_dashboard_counts() does not exist"), true);
    assert.equal(isMissingPhase4Schema("Invalid password"), false);
    assert.match(
      friendlyPhase4Error("relation public.reports does not exist"),
      /Phase 4 database migration/i
    );
  });
});
