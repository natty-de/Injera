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
import { SAMPLE_LISTINGS } from "@/lib/data";
import type { BagItem, Listing, Locale, SentRequest } from "@/lib/types";

const STORAGE_KEYS = {
  locale: "injera-locale",
  saved: "injera-saved",
  bag: "injera-bag",
  custom: "injera-custom-listings",
  requests: "injera-requests",
} as const;

interface ToastState {
  message: string;
  id: number;
}

interface MarketplaceContextValue {
  hydrated: boolean;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  allListings: Listing[];
  customListings: Listing[];
  savedIds: string[];
  toggleSaved: (id: string) => void;
  isSaved: (id: string) => boolean;
  bag: BagItem[];
  bagCount: number;
  addToBag: (
    listingId: string,
    quantity?: number,
    fulfillmentChoice?: "pickup" | "delivery"
  ) => void;
  updateBagQty: (listingId: string, quantity: number) => void;
  updateBagFulfillment: (
    listingId: string,
    fulfillmentChoice: "pickup" | "delivery"
  ) => void;
  removeFromBag: (listingId: string) => void;
  clearSellerFromBag: (sellerId: string) => void;
  addCustomListing: (listing: Listing) => void;
  deleteCustomListing: (id: string) => void;
  sentRequests: SentRequest[];
  addSentRequest: (request: SentRequest) => void;
  showToast: (message: string) => void;
}

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore restricted storage errors.
  }
}

export function MarketplaceProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [locale, setLocaleState] = useState<Locale>("en");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [bag, setBag] = useState<BagItem[]>([]);
  const [customListings, setCustomListings] = useState<Listing[]>([]);
  const [sentRequests, setSentRequests] = useState<SentRequest[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Hydrate persisted browser state once on mount.
  useEffect(() => {
    const savedLocale = safeReadJson<Locale>(STORAGE_KEYS.locale, "en");
    const saved = safeReadJson<string[]>(STORAGE_KEYS.saved, []);
    const storedBag = safeReadJson<BagItem[]>(STORAGE_KEYS.bag, []);
    const storedCustom = safeReadJson<Listing[]>(STORAGE_KEYS.custom, []);
    const storedRequests = safeReadJson<SentRequest[]>(STORAGE_KEYS.requests, []);

    const timer = window.setTimeout(() => {
      if (savedLocale === "en" || savedLocale === "am") {
        setLocaleState(savedLocale);
      }
      if (Array.isArray(saved)) setSavedIds(saved);
      if (Array.isArray(storedBag)) setBag(storedBag);
      if (Array.isArray(storedCustom)) setCustomListings(storedCustom);
      if (Array.isArray(storedRequests)) setSentRequests(storedRequests);
      setHydrated(true);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const showToast = useCallback((message: string) => {
    setToast({ message, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    safeWriteJson(STORAGE_KEYS.locale, next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: Locale = prev === "en" ? "am" : "en";
      safeWriteJson(STORAGE_KEYS.locale, next);
      return next;
    });
  }, []);

  const allListings = useMemo(
    () => [...customListings, ...SAMPLE_LISTINGS],
    [customListings]
  );

  const toggleSaved = useCallback(
    (id: string) => {
      setSavedIds((prev) => {
        const exists = prev.includes(id);
        const next = exists ? prev.filter((item) => item !== id) : [id, ...prev];
        safeWriteJson(STORAGE_KEYS.saved, next);
        showToast(exists ? "Removed from saved" : "Saved for later");
        return next;
      });
    },
    [showToast]
  );

  const isSaved = useCallback(
    (id: string) => savedIds.includes(id),
    [savedIds]
  );

  const addToBag = useCallback(
    (
      listingId: string,
      quantity = 1,
      fulfillmentChoice: "pickup" | "delivery" = "pickup"
    ) => {
      setBag((prev) => {
        const existing = prev.find((item) => item.listingId === listingId);
        const next = existing
          ? prev.map((item) =>
              item.listingId === listingId
                ? {
                    ...item,
                    quantity: item.quantity + quantity,
                    fulfillmentChoice,
                  }
                : item
            )
          : [...prev, { listingId, quantity, fulfillmentChoice }];
        safeWriteJson(STORAGE_KEYS.bag, next);
        return next;
      });
      showToast("Added to bag");
    },
    [showToast]
  );

  const updateBagQty = useCallback((listingId: string, quantity: number) => {
    setBag((prev) => {
      const next =
        quantity <= 0
          ? prev.filter((item) => item.listingId !== listingId)
          : prev.map((item) =>
              item.listingId === listingId ? { ...item, quantity } : item
            );
      safeWriteJson(STORAGE_KEYS.bag, next);
      return next;
    });
  }, []);

  const updateBagFulfillment = useCallback(
    (listingId: string, fulfillmentChoice: "pickup" | "delivery") => {
      setBag((prev) => {
        const next = prev.map((item) =>
          item.listingId === listingId ? { ...item, fulfillmentChoice } : item
        );
        safeWriteJson(STORAGE_KEYS.bag, next);
        return next;
      });
    },
    []
  );

  const removeFromBag = useCallback((listingId: string) => {
    setBag((prev) => {
      const next = prev.filter((item) => item.listingId !== listingId);
      safeWriteJson(STORAGE_KEYS.bag, next);
      return next;
    });
  }, []);

  const clearSellerFromBag = useCallback(
    (sellerId: string) => {
      const sellerListingIds = new Set(
        allListings.filter((l) => l.sellerId === sellerId).map((l) => l.id)
      );
      setBag((prev) => {
        const next = prev.filter((item) => !sellerListingIds.has(item.listingId));
        safeWriteJson(STORAGE_KEYS.bag, next);
        return next;
      });
    },
    [allListings]
  );

  const addCustomListing = useCallback(
    (listing: Listing) => {
      setCustomListings((prev) => {
        const next = [listing, ...prev];
        safeWriteJson(STORAGE_KEYS.custom, next);
        return next;
      });
      showToast("Listing published!");
    },
    [showToast]
  );

  const deleteCustomListing = useCallback(
    (id: string) => {
      setCustomListings((prev) => {
        const next = prev.filter((item) => item.id !== id);
        safeWriteJson(STORAGE_KEYS.custom, next);
        return next;
      });
      setSavedIds((prev) => {
        const next = prev.filter((item) => item !== id);
        safeWriteJson(STORAGE_KEYS.saved, next);
        return next;
      });
      setBag((prev) => {
        const next = prev.filter((item) => item.listingId !== id);
        safeWriteJson(STORAGE_KEYS.bag, next);
        return next;
      });
      showToast("Listing removed");
    },
    [showToast]
  );

  const addSentRequest = useCallback(
    (request: SentRequest) => {
      setSentRequests((prev) => {
        const next = [request, ...prev];
        safeWriteJson(STORAGE_KEYS.requests, next);
        return next;
      });
      showToast("Request logged!");
    },
    [showToast]
  );

  const bagCount = useMemo(
    () => bag.reduce((sum, item) => sum + item.quantity, 0),
    [bag]
  );

  const value = useMemo<MarketplaceContextValue>(
    () => ({
      hydrated,
      locale,
      setLocale,
      toggleLocale,
      allListings,
      customListings,
      savedIds,
      toggleSaved,
      isSaved,
      bag,
      bagCount,
      addToBag,
      updateBagQty,
      updateBagFulfillment,
      removeFromBag,
      clearSellerFromBag,
      addCustomListing,
      deleteCustomListing,
      sentRequests,
      addSentRequest,
      showToast,
    }),
    [
      hydrated,
      locale,
      setLocale,
      toggleLocale,
      allListings,
      customListings,
      savedIds,
      toggleSaved,
      isSaved,
      bag,
      bagCount,
      addToBag,
      updateBagQty,
      updateBagFulfillment,
      removeFromBag,
      clearSellerFromBag,
      addCustomListing,
      deleteCustomListing,
      sentRequests,
      addSentRequest,
      showToast,
    ]
  );

  return (
    <MarketplaceContext.Provider value={value}>
      {children}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="toast-in fixed bottom-6 left-1/2 z-50 rounded-full border border-border-subtle bg-foreground px-5 py-2.5 text-sm font-medium text-background shadow-lg"
        >
          {toast.message}
        </div>
      )}
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) {
    throw new Error("useMarketplace must be used inside <MarketplaceProvider>");
  }
  return ctx;
}
