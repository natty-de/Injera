"use client";

import { useState } from "react";
import { submitReport } from "@/lib/phase5";

export function ReportButton({
  userId,
  targetType,
  targetId,
}: {
  userId: string | null;
  targetType: "listing" | "demand" | "shop";
  targetId: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  if (!userId) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setMsg("");
          setOpen(true);
        }}
        className="text-xs font-semibold text-foreground/55 underline underline-offset-4 hover:text-foreground cursor-pointer"
      >
        Report
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-foreground/15 bg-background p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold">Report {targetType}</h2>
            <p className="mt-1 text-xs text-foreground/65">
              Tell our admins briefly what looks wrong.
            </p>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., misleading price, spam, or unsafe item..."
              className="mt-3 w-full rounded-2xl border border-foreground/20 bg-surface px-4 py-2.5 text-sm focus:border-accent focus:outline-none"
            />
            {msg && <p className="mt-2 text-xs font-semibold text-accent">{msg}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full border border-foreground/20 px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || reason.trim().length < 3}
                onClick={() => {
                  setBusy(true);
                  void submitReport({
                    reporterId: userId,
                    targetType,
                    targetId,
                    reason,
                  }).then((res) => {
                    setBusy(false);
                    if (!res.ok) setMsg(res.error);
                    else {
                      setReason("");
                      setMsg("Report submitted. Thank you!");
                      window.setTimeout(() => setOpen(false), 900);
                    }
                  });
                }}
                className="rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-50 cursor-pointer"
              >
                {busy ? "Sending..." : "Submit report"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
