"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  fetchMyNotifications,
  markNotificationRead,
  type NotificationRecord,
} from "@/lib/phase5";

export function NotificationBell({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    void fetchMyNotifications().then((res) => {
      if (!active) return;
      if (res.ok) setItems(res.notifications);
      else if (res.missing) setMissing(true);
    });
    return () => {
      active = false;
    };
  }, [signedIn]);

  if (!signedIn || missing) return null;

  const unread = items.filter((n) => !n.is_read).length;

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Notifications"
        onClick={() => setOpen((p) => !p)}
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-foreground/15 bg-surface hover:border-accent cursor-pointer"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-ink">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-3xl border border-foreground/15 bg-background p-4 shadow-2xl z-40"
        >
          <div className="flex items-center justify-between border-b border-foreground/12 pb-2">
            <p className="text-sm font-bold">Notifications</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-foreground/60 hover:text-foreground cursor-pointer"
            >
              Close
            </button>
          </div>
          {items.length === 0 ? (
            <p className="py-6 text-center text-xs text-foreground/60">
              No notifications yet.
            </p>
          ) : (
            <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto text-xs">
              {items.map((n) => (
                <li
                  key={n.id}
                  className={`rounded-2xl border p-3 ${
                    n.is_read
                      ? "border-foreground/10 bg-surface/60"
                      : "border-accent/40 bg-accent/10"
                  }`}
                >
                  <Link
                    href={n.link}
                    onClick={() => {
                      setOpen(false);
                      if (!n.is_read) {
                        void markNotificationRead(n.id).then(() =>
                          setItems((prev) =>
                            prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x))
                          )
                        );
                      }
                    }}
                    className="block"
                  >
                    <p className="font-bold">{n.title}</p>
                    {n.body && <p className="mt-0.5 text-foreground/72">{n.body}</p>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
