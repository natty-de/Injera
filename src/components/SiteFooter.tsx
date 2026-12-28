"use client";

import Link from "next/link";
import { InjeraIcon } from "@/components/InjeraLogo";
import { getText } from "@/lib/i18n";
import { useMarketplace } from "@/lib/store";

export function SiteFooter() {
  const { locale } = useMarketplace();
  const t = getText(locale);

  return (
    <footer className="mt-16 border-t border-border-subtle bg-surface/60">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-sm">
            <Link href="/home" className="inline-flex items-center gap-2.5">
              <InjeraIcon className="h-7 w-7" />
              <span className="text-lg font-semibold tracking-tight text-foreground">
                Injera
              </span>
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              {t.brandTag} — connecting Ethiopians in the United Kingdom and South Korea.
            </p>
          </div>

          <div className="flex flex-wrap gap-8 text-sm">
            <div>
              <p className="font-semibold text-foreground">Explore</p>
              <ul className="mt-2.5 space-y-1.5 text-muted">
                <li>
                  <Link href="/home" className="hover:text-foreground transition-colors">
                    {t.navHome}
                  </Link>
                </li>
                <li>
                  <Link href="/saved" className="hover:text-foreground transition-colors">
                    {t.navSaved}
                  </Link>
                </li>
                <li>
                  <Link href="/bag" className="hover:text-foreground transition-colors">
                    {t.navBag}
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="font-semibold text-foreground">Community</p>
              <ul className="mt-2.5 space-y-1.5 text-muted">
                <li>
                  <Link href="/sell" className="hover:text-foreground transition-colors">
                    {t.postFirst}
                  </Link>
                </li>
                <li>
                  <Link href="/about" className="hover:text-foreground transition-colors">
                    {t.navAbout}
                  </Link>
                </li>
                <li>
                  <Link href="/" className="hover:text-foreground transition-colors">
                    Intro animation
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 border-t border-border-subtle pt-5 flex flex-col gap-2 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>Injera (working name) · UK (£) &amp; South Korea (₩)</span>
          <span>{t.footerNote}</span>
        </div>
      </div>
    </footer>
  );
}
