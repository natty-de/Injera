"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Locale = "en" | "am";

const STORAGE_KEY = "injera-locale";

const DICTIONARY: Record<Locale, Record<string, string>> = {
  en: {
    "nav.home": "Home",
    "nav.shop": "Shop",
    "nav.orders": "Orders",
    "nav.saved": "Saved",
    "nav.demands": "Demands",
    "nav.myShop": "My Shop",
    "nav.dashboard": "Dashboard",
    "nav.admin": "Admin",
    "nav.cart": "Cart",
    "nav.account": "Account",
    "nav.signIn": "Sign in",
    "nav.signOut": "Sign out",
    "nav.preorders": "Pre-orders",
    "lang.label": "Language",
  },
  am: {
    "nav.home": "መነሻ",
    "nav.shop": "ሱቅ",
    "nav.orders": "ትዕዛዞች",
    "nav.saved": "የተቀመጡ",
    "nav.demands": "ጥያቄዎች",
    "nav.myShop": "የእኔ ሱቅ",
    "nav.dashboard": "ዳሽቦርድ",
    "nav.admin": "አስተዳዳሪ",
    "nav.cart": "ቅርጫት",
    "nav.account": "መለያ",
    "nav.signIn": "ግባ",
    "nav.signOut": "ውጣ",
    "nav.preorders": "ቅድመ-ትዕዛዝ",
    "lang.label": "ቋንቋ",
  },
};

interface I18nValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored === "am" || stored === "en") setLocaleState(stored);
      } catch {
        // Ignore storage errors.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
      document.documentElement.lang = next;
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const t = useCallback(
    (key: string) => DICTIONARY[locale][key] ?? DICTIONARY.en[key] ?? key,
    [locale]
  );

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      locale: "en" as Locale,
      setLocale: () => {},
      t: (key: string) => DICTIONARY.en[key] ?? key,
    };
  }
  return ctx;
}
