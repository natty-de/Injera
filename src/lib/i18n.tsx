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
    // Home
    "home.collections": "Collections",
    "home.weeklyPreorders": "Weekly Injera Pre-orders →",
    "home.howItWorks": "How Injera works",
    // Shop
    "shop.eyebrow": "Supermarket",
    "shop.title": "Shop Injera",
    "shop.searchPlaceholder": "Search items, ingredients, origin, city, shop...",
    "shop.allRegions": "All Regions",
    "shop.allCategories": "All categories",
    "shop.allCities": "All cities",
    "shop.sortNewest": "Newest",
    "shop.sortPriceAsc": "Price: Low → High",
    "shop.sortPriceDesc": "Price: High → Low",
    "shop.addToCart": "+ Add to cart",
    "shop.soldOut": "Sold out",
    "shop.cartCheckout": "Cart & Checkout",
    "shop.emptyTitle": "No items in the shop yet",
    "shop.noMatch": "No items match your filter",
    "shop.resetFilters": "Reset filters",
    "shop.postDemand": "Post a demand",
    // Product
    "product.backToShop": "← Back to Shop",
    "product.share": "Share",
    "product.handover": "Handover",
    "product.schedule": "Schedule",
    "product.origin": "Origin",
    "product.freshness": "Freshness",
    "product.ingredients": "Ingredients",
    "product.orderLimit": "Order limit",
    "product.soldBy": "Sold by",
    "product.addToCart": "Add to cart",
    "product.viewCart": "View Cart",
    "product.notFound": "Item not found",
    // Checkout
    "checkout.eyebrow": "Checkout",
    "checkout.title": "Cart & Orders",
    "checkout.continue": "← Continue shopping",
    "checkout.tabCart": "Cart",
    "checkout.tabOrders": "My Orders",
    "checkout.emptyTitle": "Your cart is empty",
    "checkout.goShop": "Go to Shop",
    "checkout.handover": "Handover",
    "checkout.pickup": "Local pickup",
    "checkout.delivery": "Delivery",
    "checkout.paymentMethod": "Payment method",
    "checkout.orderTotal": "Order total",
    "checkout.signInOrder": "Sign in to place order",
    // Orders
    "orders.eyebrow": "Buyer",
    "orders.title": "My Orders",
    "orders.browseShop": "Browse Shop",
    "orders.emptyTitle": "No orders yet",
    "orders.orderAgain": "Order again",
    "orders.cancel": "Cancel",
    "orders.leaveReview": "Leave review",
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
    // Home
    "home.collections": "የበዓል ስብስቦች",
    "home.weeklyPreorders": "ሳምንታዊ የእንጀራ ቅድመ-ትዕዛዝ →",
    "home.howItWorks": "እንጀራ እንዴት ይሰራል",
    // Shop
    "shop.eyebrow": "ገበያ",
    "shop.title": "እንጀራ ሱቅ",
    "shop.searchPlaceholder": "እቃ፣ ቅመም፣ ከተማ ወይም ሱቅ ይፈልጉ...",
    "shop.allRegions": "ሁሉም ክልሎች",
    "shop.allCategories": "ሁሉም ምድቦች",
    "shop.allCities": "ሁሉም ከተሞች",
    "shop.sortNewest": "አዲስ",
    "shop.sortPriceAsc": "ዋጋ: ዝቅተኛ → ከፍተኛ",
    "shop.sortPriceDesc": "ዋጋ: ከፍተኛ → ዝቅተኛ",
    "shop.addToCart": "+ ወደ ቅርጫት ጨምር",
    "shop.soldOut": "አልቋል",
    "shop.cartCheckout": "ቅርጫት እና ክፍያ",
    "shop.emptyTitle": "በሱቁ ውስጥ ገና እቃ የለም",
    "shop.noMatch": "ከፍለጋዎ ጋር የሚመሳሰል እቃ የለም",
    "shop.resetFilters": "ማጣሪያዎችን ዳግም አስጀምር",
    "shop.postDemand": "ጥያቄ አቅርብ",
    // Product
    "product.backToShop": "← ወደ ሱቅ ተመለስ",
    "product.share": "አጋራ",
    "product.handover": "የመረከቢያ መንገድ",
    "product.schedule": "የጊዜ ሰሌዳ",
    "product.origin": "ምንጭ",
    "product.freshness": "ትኩስነት",
    "product.ingredients": "ግብዓቶች",
    "product.orderLimit": "የትዕዛዝ ገደብ",
    "product.soldBy": "ሻጭ",
    "product.addToCart": "ወደ ቅርጫት ጨምር",
    "product.viewCart": "ቅርጫት ይመልከቱ",
    "product.notFound": "እቃው አልተገኘም",
    // Checkout
    "checkout.eyebrow": "ክፍያ",
    "checkout.title": "ቅርጫት እና ትዕዛዞች",
    "checkout.continue": "← ግብይት ቀጥል",
    "checkout.tabCart": "ቅርጫት",
    "checkout.tabOrders": "ትዕዛዞቼ",
    "checkout.emptyTitle": "ቅርጫትዎ ባዶ ነው",
    "checkout.goShop": "ወደ ሱቅ ሂድ",
    "checkout.handover": "የመረከቢያ መንገድ",
    "checkout.pickup": "በአካል መውሰድ",
    "checkout.delivery": "ማድረስ",
    "checkout.paymentMethod": "የክፍያ ዘዴ",
    "checkout.orderTotal": "ጠቅላላ ዋጋ",
    "checkout.signInOrder": "ለማዘዝ ይግቡ",
    // Orders
    "orders.eyebrow": "ገዢ",
    "orders.title": "ትዕዛዞቼ",
    "orders.browseShop": "ሱቅ ይመልከቱ",
    "orders.emptyTitle": "ገና ትዕዛዝ የለም",
    "orders.orderAgain": "እንደገና እዘዝ",
    "orders.cancel": "ሰርዝ",
    "orders.leaveReview": "ግምገማ ስጥ",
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
