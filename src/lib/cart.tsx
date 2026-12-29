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
import type { ListingRecord, ListingRegion } from "@/lib/listings";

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
  quantity: number;
}

interface CartContextValue {
  items: CartEntry[];
  itemCount: number;
  addItem: (listing: ListingRecord, quantity?: number) => void;
  updateQty: (listingId: string, quantity: number) => void;
  removeItem: (listingId: string) => void;
  clearSeller: (sellerId: string) => void;
  clearAll: () => void;
  showToast: (message: string) => void;
}

const CART_KEY = "injera-cart-v1";
const CartContext = createContext<CartContextValue | null>(null);

function saveCart(items: CartEntry[]) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors.
  }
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
        if (Array.isArray(parsed)) setItems(parsed as CartEntry[]);
      } catch {
        // Ignore corrupt storage.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const showToast = useCallback((message: string) => {
    setToast({ id: Date.now(), message });
  }, []);

  const addItem = useCallback(
    (listing: ListingRecord, quantity = 1) => {
      setItems((prev) => {
        const existing = prev.find((i) => i.listing_id === listing.id);
        const maxQty = listing.stock_qty > 0 ? listing.stock_qty : 99;
        const next = existing
          ? prev.map((i) =>
              i.listing_id === listing.id
                ? { ...i, quantity: Math.min(maxQty, i.quantity + quantity) }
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
                quantity: Math.min(maxQty, quantity),
              },
            ];
        saveCart(next);
        return next;
      });
      showToast(`Added "${listing.title}" to cart`);
    },
    [showToast]
  );

  const updateQty = useCallback((listingId: string, quantity: number) => {
    setItems((prev) => {
      const next =
        quantity <= 0
          ? prev.filter((i) => i.listing_id !== listingId)
          : prev.map((i) => (i.listing_id === listingId ? { ...i, quantity } : i));
      saveCart(next);
      return next;
    });
  }, []);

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
      showToast,
    }),
    [items, itemCount, addItem, updateQty, removeItem, clearSeller, clearAll, showToast]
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
