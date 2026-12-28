"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { InjeraIcon } from "@/components/InjeraLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getText } from "@/lib/i18n";
import { useMarketplace } from "@/lib/store";

export function SiteHeader() {
  const pathname = usePathname();
  const { locale, toggleLocale, savedIds, bagCount, hydrated } = useMarketplace();
  const t = getText(locale);

  const isActive = (href: string) =>
    href === "/home" ? pathname === "/home" : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-30 border-b border-border-subtle bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand */}
        <Link
          href="/home"
          className="inline-flex shrink-0 items-center gap-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          <InjeraIcon className="h-8 w-8" />
          <span className="text-xl font-semibold tracking-tight text-foreground">
            Injera
          </span>
        </Link>

        {/* Primary nav */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 md:flex"
        >
          <Link
            href="/home"
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              isActive("/home")
                ? "bg-accent-soft text-foreground"
                : "text-muted hover:bg-surface hover:text-foreground"
            }`}
          >
            {t.navHome}
          </Link>
          <Link
            href="/saved"
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              isActive("/saved")
                ? "bg-accent-soft text-foreground"
                : "text-muted hover:bg-surface hover:text-foreground"
            }`}
          >
            <span>{t.navSaved}</span>
            {hydrated && savedIds.length > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-surface-strong px-1.5 text-xs font-semibold text-foreground">
                {savedIds.length}
              </span>
            )}
          </Link>
          <Link
            href="/about"
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              isActive("/about")
                ? "bg-accent-soft text-foreground"
                : "text-muted hover:bg-surface hover:text-foreground"
            }`}
          >
            {t.navAbout}
          </Link>
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Language switcher */}
          <button
            type="button"
            onClick={toggleLocale}
            aria-label={locale === "en" ? "Switch language to Amharic" : "Switch language to English"}
            title={locale === "en" ? "አማርኛ" : "English"}
            className="inline-flex h-9 items-center justify-center rounded-full border border-border-subtle bg-background px-2.5 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:bg-surface cursor-pointer"
          >
            {locale === "en" ? "አማ" : "EN"}
          </button>

          {/* Mobile saved shortcut */}
          <Link
            href="/saved"
            aria-label={t.navSaved}
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle transition-colors hover:border-accent hover:bg-surface md:hidden ${
              isActive("/saved") ? "bg-accent-soft" : "bg-background"
            }`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
              <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8Z" />
            </svg>
            {hydrated && savedIds.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-ink">
                {savedIds.length}
              </span>
            )}
          </Link>

          {/* Bag */}
          <Link
            href="/bag"
            aria-label={t.navBag}
            className={`relative inline-flex h-9 items-center gap-1.5 rounded-full border border-border-subtle px-3 text-sm font-medium transition-colors hover:border-accent hover:bg-surface ${
              isActive("/bag") ? "bg-accent-soft text-foreground" : "bg-background text-foreground"
            }`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            <span className="hidden sm:inline">{t.navBag}</span>
            {hydrated && bagCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-accent-ink">
                {bagCount}
              </span>
            )}
          </Link>

          {/* Sell button */}
          <Link
            href="/sell"
            className="inline-flex h-9 items-center gap-1 rounded-full bg-accent px-3.5 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>{t.navSell}</span>
          </Link>

          {/* Inline Theme Toggle */}
          <ThemeToggle variant="inline" />
        </div>
      </div>
    </header>
  );
}
