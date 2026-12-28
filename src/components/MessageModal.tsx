"use client";

import { useEffect, useState } from "react";
import { getText } from "@/lib/i18n";
import { useMarketplace } from "@/lib/store";
import type { ContactApp } from "@/lib/types";

interface MessageModalProps {
  open: boolean;
  onClose: () => void;
  sellerName: string;
  contactApp: ContactApp;
  contactHandle: string;
  initialMessage: string;
}

export function MessageModal({
  open,
  onClose,
  sellerName,
  contactApp,
  contactHandle,
  initialMessage,
}: MessageModalProps) {
  const { locale, showToast } = useMarketplace();
  const t = getText(locale);
  const [message, setMessage] = useState(initialMessage);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      showToast(t.copied);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast("Copy blocked — select text and copy manually.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${t.messageSeller}: ${sellerName}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-border-subtle bg-background p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              {contactApp}
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">
              {sellerName}
            </h2>
            <p className="mt-0.5 text-xs text-muted">{contactHandle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle text-foreground hover:bg-surface cursor-pointer"
          >
            ✕
          </button>
        </div>

        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={6}
          className="mt-4 w-full rounded-2xl border border-border-subtle bg-surface p-3.5 text-sm leading-relaxed text-foreground focus:border-accent focus:outline-none"
        />

        <p className="mt-2.5 text-xs text-muted">
          Demo mode: copy this ready-made message and paste it into {contactApp} once real seller handles go live.
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border-subtle px-4 py-2 text-sm font-medium text-foreground hover:bg-surface cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink hover:opacity-90 cursor-pointer"
          >
            {copied ? t.copied : t.copyMessage}
          </button>
        </div>
      </div>
    </div>
  );
}
