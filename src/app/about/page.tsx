"use client";

import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { REGION_LIST } from "@/lib/data";
import { getText } from "@/lib/i18n";
import { useMarketplace } from "@/lib/store";

export default function AboutPage() {
  const { locale } = useMarketplace();
  const t = getText(locale);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-8 sm:px-6 sm:pt-12">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
          {t.brandTag}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {t.aboutTitle}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
          Injera makes it effortless for Ethiopians living abroad to find fresh food,
          authentic spices, and cultural goods right in their city — starting in the
          United Kingdom and South Korea, without cluttered storefronts or guesswork.
        </p>

        {/* Launch regions */}
        <section className="mt-10 grid gap-4 md:grid-cols-2">
          {REGION_LIST.map((r) => (
            <div
              key={r.code}
              className="rounded-3xl border border-border-subtle bg-surface p-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-foreground">{r.name}</h2>
                <span className="rounded-full bg-accent px-2.5 py-0.5 font-mono text-xs font-bold text-accent-ink">
                  {r.currencyCode} ({r.currencySymbol})
                </span>
              </div>
              <p className="mt-2 text-sm text-muted">{r.deliveryNote}</p>
              <p className="mt-3 text-xs text-foreground">
                <span className="font-semibold">Main hubs:</span> {r.cities.join(", ")}
              </p>
              <p className="mt-1 text-xs text-foreground">
                <span className="font-semibold">Common chat app:</span> {r.defaultContact}
              </p>
            </div>
          ))}
        </section>

        {/* Safety checklist */}
        <section className="mt-10 rounded-3xl border border-border-subtle bg-surface p-6 sm:p-8">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Simple safety checklist
          </h2>
          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-foreground">
            {[
              "Meet in well-lit public spots (like train stations such as Itaewon Exit 3 or local high streets) for first-time pickups.",
              "Exact home addresses are never shown publicly on listings — only neighborhood areas until both sides confirm.",
              "Check seller ratings, verified badges, and recent community review tags before confirming large orders.",
              "For fresh food (injera, niter kibbeh, shiro), ask when the batch was baked and keep it chilled after pickup.",
            ].map((tip) => (
              <li key={tip} className="flex items-start gap-2.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Current phase note */}
        <section className="mt-10 rounded-3xl border border-border-subtle bg-accent-soft p-6">
          <h2 className="text-base font-bold text-foreground">
            What works right now (Demo Build) vs. What comes next
          </h2>
          <div className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="font-semibold text-foreground">Live right now</p>
              <ul className="mt-1.5 space-y-1 text-muted">
                <li>• UK (£) &amp; Korea (₩) browsing, search &amp; filters</li>
                <li>• English / አማርኛ (Amharic) UI toggle</li>
                <li>• Light / Dark theme toggle</li>
                <li>• Saved items, multi-seller bag &amp; message drafts</li>
                <li>• Posting &amp; managing local test listings</li>
              </ul>
            </div>
            <div>
              <p className="font-semibold text-foreground">Next phase (backend)</p>
              <ul className="mt-1.5 space-y-1 text-muted">
                <li>• Real accounts &amp; seller verification</li>
                <li>• Shared database + photo uploads</li>
                <li>• In-app messaging &amp; order status</li>
                <li>• Protected payments (Stripe / local rails)</li>
              </ul>
            </div>
          </div>
          <div className="mt-5">
            <Link
              href="/home"
              className="inline-flex rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink hover:opacity-90"
            >
              ← {t.backToMarket}
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
