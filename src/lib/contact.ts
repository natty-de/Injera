import type { ListingContactApp } from "./listings.ts";

/**
 * Builds a safe one-tap WhatsApp or Telegram link with a prefilled message.
 * KakaoTalk uses copy-ID because it does not support universal web prefill links.
 */
export function buildContactLink(
  app: ListingContactApp,
  handle: string,
  message: string
): string | null {
  const clean = handle.trim();
  if (!clean) return null;

  if (app === "WhatsApp") {
    const digits = clean.replace(/[^\d]/g, "");
    if (digits.length < 7) return null;
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }

  if (app === "Telegram") {
    const username = clean.replace(/^@+/, "").replace(/[^a-zA-Z0-9_]/g, "");
    if (username.length < 3) return null;
    return `https://t.me/${username}?text=${encodeURIComponent(message)}`;
  }

  return null;
}
