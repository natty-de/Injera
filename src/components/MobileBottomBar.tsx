"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/lib/cart";
import { useI18n } from "@/lib/i18n";

export function MobileBottomBar() {
  const pathname = usePathname();
  const { itemCount } = useCart();
  const { t } = useI18n();

  // Hide on the splash page so the baking injera animation stays completely clean.
  if (pathname === "/") return null;

  const items = [
    { href: "/home", label: t("nav.home") },
    { href: "/shop", label: t("nav.shop") },
    { href: "/demands", label: t("nav.demands") },
    { href: "/checkout", label: itemCount > 0 ? `${t("nav.cart")} (${itemCount})` : t("nav.cart") },
    { href: "/account", label: t("nav.account") },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-foreground/12 bg-background/95 backdrop-blur-md md:hidden"
    >
      <div className="grid grid-cols-5">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-semibold transition-colors ${
                active ? "text-accent" : "text-foreground/65"
              }`}
            >
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
