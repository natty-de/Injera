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
import type {
  ListingFulfillment,
  ListingRecord,
  ListingRegion,
} from "@/lib/listings";

export interface CartEntry {
  listing_id: string;
  seller_id: string;
  seller_name: string;
  title: string;
  unit: string;
  price: number;
  region: ListingRegion;
  image_url: string | null;
  category: ListingRecord["category"];
  fulfillment: ListingFulfillment;
  stock_qty: number;
  max_per_buyer: number;
  quantity: number;
}

export interface CartSyncResult {
  removedTitles: string[];
  priceChangedTitles: string[];
  cappedTitles: string[];
}

interface CartContextValue {
  items: CartEntry[];
  itemCount: number;
  addItem: (listing: ListingRecord, quantity?: number) => void;
  updateQty: (listingId: string, quantity: number, maxStock?: number) => void;
  removeItem: (listingId: string) => void;
  clearSeller: (sellerId: string) => void;
  clearAll: () => void;
  syncWithListings: (listings: ListingRecord[]) => CartSyncResult;
  showToast: (message: string) => void;
}

const CART_KEY = "injera-cart-v1";
const CartContext = createContext<CartContextValue | null>(null);

function saveCart(items: CartEntry[]) {
  try {
    if (items.length === 0) localStorage.removeItem(CART_KEY);
    else localStorage.setItem(CART_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors.
  }
}

export function clearStoredCart() {
  try {
    localStorage.removeItem(CART_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function getEffectiveMaxQty(stockQty: number, maxPerBuyer: number): number {
  const safeStock = Number.isFinite(stockQty) ? Math.max(0, Math.floor(stockQty)) : 0;
  const safeLimit = Number.isFinite(maxPerBuyer) ? Math.max(1, Math.floor(maxPerBuyer)) : 50;
  return Math.min(safeStock, safeLimit);
}

export function clampQuantityToStock(requested: number, maxAllowed: number): number {
  if (!Number.isFinite(maxAllowed) || maxAllowed <= 0) return 0;
  if (!Number.isFinite(requested) || requested <= 0) return 0;
  return Math.min(Math.floor(requested), Math.floor(maxAllowed));
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartEntry[]>([]);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(CART_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const normalized = parsed
            .filter((entry) => entry && typeof entry.listing_id === "string")
            .map((entry) => ({
              ...entry,
              fulfillment:
                entry.fulfillment === "pickup" ||
                entry.fulfillment === "delivery" ||
                entry.fulfillment === "both"
                  ? entry.fulfillment
                  : "both",
              stock_qty: Number.isFinite(Number(entry.stock_qty))
                ? Number(entry.stock_qty)
                : 99,
              max_per_buyer: Number.isFinite(Number(entry.max_per_buyer))
                ? Math.max(1, Math.min(100, Number(entry.max_per_buyer)))
                : 50,
            })) as CartEntry[];
          setItems(normalized);
        }
      } catch {
        // Ignore corrupt storage.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Listen for sign-out events dispatched from auth.ts so cart clears immediately.
  useEffect(() => {
    function handleClear() {
      setItems([]);
      clearStoredCart();
    }
    window.addEventListener("injera-cart-clear", handleClear);
    return () => window.removeEventListener("injera-cart-clear", handleClear);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  const showToast = useCallback((message: string) => {
    setToast({ id: Date.now(), message });
  }, []);

  const addItem = useCallback(
    (listing: ListingRecord, quantity = 1) => {
      if (listing.stock_qty <= 0) {
        showToast(`"${listing.title}" is out of stock`);
        return;
      }

      let hitCap = false;
      const limit = Math.max(1, listing.max_per_buyer || 50);
      const maxQty = getEffectiveMaxQty(listing.stock_qty, limit);
      setItems((prev) => {
        const existing = prev.find((i) => i.listing_id === listing.id);
        const target = (existing?.quantity ?? 0) + quantity;
        const capped = clampQuantityToStock(target, maxQty);
        if (target > maxQty) hitCap = true;

        const next = existing
          ? prev.map((i) =>
              i.listing_id === listing.id
                ? {
                    ...i,
                    seller_name: listing.seller_name || i.seller_name,
                    title: listing.title,
                    unit: listing.unit,
                    price: listing.price,
                    image_url: listing.image_url,
                    fulfillment: listing.fulfillment,
                    stock_qty: listing.stock_qty,
                    max_per_buyer: limit,
                    quantity: capped,
                  }
                : i
            )
          : [
              ...prev,
              {
                listing_id: listing.id,
                seller_id: listing.seller_id,
                seller_name: listing.seller_name || "Shop",
                title: listing.title,
                unit: listing.unit,
                price: listing.price,
                region: listing.region,
                image_url: listing.image_url,
                category: listing.category,
                fulfillment: listing.fulfillment,
                stock_qty: listing.stock_qty,
                max_per_buyer: limit,
                quantity: capped,
              },
            ];
        saveCart(next);
        return next;
      });
      showToast(
        hitCap
          ? limit < listing.stock_qty
            ? `Limit reached: max ${limit} per buyer for "${listing.title}"`
            : `Max stock (${listing.stock_qty}) reached for "${listing.title}"`
          : `Added "${listing.title}" to cart`
      );
    },
    [showToast]
  );

  const updateQty = useCallback(
    (listingId: string, quantity: number, maxStock?: number) => {
      setItems((prev) => {
        const next = prev.flatMap((item) => {
          if (item.listing_id !== listingId) return [item];
          if (quantity <= 0) return [];
          const cap = maxStock ?? getEffectiveMaxQty(item.stock_qty, item.max_per_buyer);
          const clamped = cap > 0 ? clampQuantityToStock(quantity, cap) : quantity;
          return clamped <= 0 ? [] : [{ ...item, quantity: clamped }];
        });
        saveCart(next);
        return next;
      });
    },
    []
  );

  const removeItem = useCallback((listingId: string) => {
    setItems((prev) => {
      const next = prev.filter((i) => i.listing_id !== listingId);
      saveCart(next);
      return next;
    });
  }, []);

  const clearSeller = useCallback((sellerId: string) => {
    setItems((prev) => {
      const next = prev.filter((i) => i.seller_id !== sellerId);
      saveCart(next);
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setItems([]);
    saveCart([]);
  }, []);

  const syncWithListings = useCallback((listings: ListingRecord[]): CartSyncResult => {
    const byId = new Map(listings.map((l) => [l.id, l]));
    const removedTitles: string[] = [];
    const priceChangedTitles: string[] = [];
    const cappedTitles: string[] = [];

    setItems((prev) => {
      const next: CartEntry[] = [];
      for (const entry of prev) {
        const live = byId.get(entry.listing_id);
        if (!live || live.status !== "active" || live.stock_qty <= 0) {
          removedTitles.push(entry.title);
          continue;
        }
        if (live.price !== entry.price) {
          priceChangedTitles.push(live.title);
        }
        const limit = Math.max(1, live.max_per_buyer || 50);
        const maxAllowed = getEffectiveMaxQty(live.stock_qty, limit);
        const cappedQty = clampQuantityToStock(entry.quantity, maxAllowed);
        if (cappedQty < entry.quantity) {
          cappedTitles.push(
            limit < live.stock_qty
              ? `${live.title} (max ${limit} per buyer)`
              : `${live.title} (${cappedQty} left)`
          );
        }
        next.push({
          ...entry,
          seller_name: live.seller_name || entry.seller_name,
          title: live.title,
          unit: live.unit,
          price: live.price,
          region: live.region,
          image_url: live.image_url,
          category: live.category,
          fulfillment: live.fulfillment,
          stock_qty: live.stock_qty,
          max_per_buyer: limit,
          quantity: cappedQty,
        });
      }
      saveCart(next);
      return next;
    });

    return { removedTitles, priceChangedTitles, cappedTitles };
  }, []);

  const itemCount = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      itemCount,
      addItem,
      updateQty,
      removeItem,
      clearSeller,
      clearAll,
      syncWithListings,
      showToast,
    }),
    [
      items,
      itemCount,
      addItem,
      updateQty,
      removeItem,
      clearSeller,
      clearAll,
      syncWithListings,
      showToast,
    ]
  );

  return (
    <CartContext.Provider value={value}>
      {children}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-foreground px-5 py-2.5 text-sm font-semibold text-background shadow-xl"
        >
          {toast.message}
        </div>
      )}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
