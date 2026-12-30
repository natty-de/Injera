"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { InjeraIcon } from "@/components/InjeraLogo";
import { NotificationBell } from "@/components/NotificationBell";
import {
  getSessionUser,
  ROLE_META,
  signOut,
  subscribeToAuthChanges,
  type SessionUser,
} from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { useI18n } from "@/lib/i18n";

export function AppHeader() {
  const pathname = usePathname();
  const { itemCount } = useCart();
  const { t } = useI18n();
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    let active = true;

    void getSessionUser().then((sessionUser) => {
      if (active) setUser(sessionUser);
    });

    const unsubscribe = subscribeToAuthChanges((sessionUser) => {
      if (active) setUser(sessionUser);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const isBuyer = user?.role === "buyer" || user?.role === "admin";
  const isSeller = user?.role === "seller" || user?.role === "admin";
  const isSignedIn = Boolean(user);

  const navClass = (href: string) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
      pathname === href || pathname.startsWith(`${href}/`)
        ? "bg-foreground/10 text-foreground font-semibold"
        : "text-foreground/72 hover:bg-surface hover:text-foreground"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-foreground/12 bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-3 pl-5 pr-20 sm:pl-8">
        <div className="flex items-center gap-4 sm:gap-6 min-w-0">
          <Link href="/home" className="inline-flex shrink-0 items-center gap-2.5">
            <InjeraIcon className="h-8 w-8" />
            <span className="text-xl font-semibold tracking-tight">Injera</span>
          </Link>

          <nav aria-label="Main navigation" className="flex items-center gap-1 overflow-x-auto">
            <Link href="/home" className={navClass("/home")}>
              {t("nav.home")}
            </Link>

            <Link href="/preorders" className={`hidden sm:inline-flex ${navClass("/preorders")}`}>
              {t("nav.preorders")}
            </Link>

            {isSeller && (
              <>
                <Link href="/seller/dashboard" className={navClass("/seller/dashboard")}>
                  {t("nav.dashboard")}
                </Link>
                <Link href="/seller" className={navClass("/seller")}>
                  {t("nav.myShop")}
                </Link>
              </>
            )}

            {isBuyer && (
              <Link href="/shop" className={navClass("/shop")}>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                  aria-hidden="true"
                >
                  <circle cx="8" cy="21" r="1" />
                  <circle cx="19" cy="21" r="1" />
                  <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
                </svg>
                <span>{t("nav.shop")}</span>
                {itemCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-accent-ink">
                    {itemCount}
                  </span>
                )}
              </Link>
            )}

            {user?.role === "buyer" && (
              <>
                <Link href="/orders" className={navClass("/orders")}>
                  {t("nav.orders")}
                </Link>
                <Link href="/saved" className={navClass("/saved")}>
                  {t("nav.saved")}
                </Link>
              </>
            )}

            {isSignedIn && (
              <Link href="/demands" className={navClass("/demands")}>
                {t("nav.demands")}
              </Link>
            )}

            {user?.role === "admin" && (
              <Link href="/admin" className={navClass("/admin")}>
                {t("nav.admin")}
              </Link>
            )}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <NotificationBell signedIn={Boolean(user)} />
          {user ? (
            <>
              <Link
                href="/account"
                className="inline-flex items-center gap-2 rounded-full border border-foreground/15 bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-accent"
              >
                <span className="max-w-[90px] truncate sm:max-w-[110px]">{user.name}</span>
                <span className="hidden rounded-full bg-foreground/10 px-2 py-0.5 text-[10px] font-bold text-foreground sm:inline">
                  {ROLE_META[user.role].label}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                className="hidden rounded-full border border-foreground/20 px-3 py-1.5 text-xs font-semibold text-foreground/80 transition-colors hover:border-accent hover:text-foreground sm:inline-flex cursor-pointer"
              >
                Sign out
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
