"use client";

import { useState } from "react";
import { buildContactLink } from "@/lib/contact";
import type { ListingContactApp } from "@/lib/listings";

export function ContactSellerButtons({
  app,
  handle,
  message,
}: {
  app: ListingContactApp;
  handle: string;
  message: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!handle.trim()) return null;

  const href = buildContactLink(app, handle, message);

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full border border-foreground/20 bg-background px-4 py-2 text-xs font-semibold hover:border-accent"
      >
        Message on {app}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(handle.trim()).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1800);
        });
      }}
      className="inline-flex items-center gap-1.5 rounded-full border border-foreground/20 bg-background px-4 py-2 text-xs font-semibold hover:border-accent cursor-pointer"
    >
      {copied ? `Copied ${app} ID!` : `Copy ${app} ID (${handle.trim()})`}
    </button>
  );
}
