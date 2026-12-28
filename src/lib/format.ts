import { REGIONS } from "@/lib/data";
import type { FulfillmentMode, RegionCode } from "@/lib/types";

export function formatPrice(amount: number, region: RegionCode): string {
  const { currencyCode } = REGIONS[region];
  const locale = region === "UK" ? "en-GB" : "ko-KR";

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: region === "KR" ? 0 : 2,
    minimumFractionDigits: region === "UK" && !Number.isInteger(amount) ? 2 : 0,
  }).format(amount);
}

export function formatFulfillment(mode: FulfillmentMode): string {
  if (mode === "pickup") return "Pickup";
  if (mode === "delivery") return "Delivery";
  return "Pickup & Delivery";
}

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
  }).format(date);
}

export function buildOrderMessage(params: {
  sellerName: string;
  items: { title: string; quantity: number; price: number; unit: string }[];
  region: RegionCode;
  fulfillment: "pickup" | "delivery";
  total: number;
  note?: string;
}): string {
  const lines = [
    `Selam ${params.sellerName},`,
    "",
    `I'd like to request this from Injera (${params.fulfillment === "pickup" ? "Local pickup" : "Delivery"}):`,
    ...params.items.map(
      (item) =>
        `• ${item.quantity}× ${item.title} (${item.unit}) — ${formatPrice(item.price * item.quantity, params.region)}`
    ),
    "",
    `Estimated total: ${formatPrice(params.total, params.region)}`,
  ];

  if (params.note?.trim()) {
    lines.push("", `Note: ${params.note.trim()}`);
  }

  lines.push("", "When would work best to confirm? Thank you!");
  return lines.join("\n");
}
