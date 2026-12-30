"use client";

import Link from "next/link";
import { useMemo, useState, type DragEvent } from "react";
import { useCart, type CartEntry } from "@/lib/cart";
import {
  formatListingPrice,
  getCategoryFallbackImage,
  type ListingRecord,
  type ListingRegion,
} from "@/lib/listings";

interface SideCartProps {
  listings: ListingRecord[];
  onCloseMobile?: () => void;
}

export function SideCart({ listings, onCloseMobile }: SideCartProps) {
  const { items, itemCount, addItem, updateQty, removeItem, clearAll } = useCart();
  const [dragActive, setDragActive] = useState(false);

  const limitsById = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of listings) {
      map.set(row.id, Math.min(row.stock_qty, Math.max(1, row.max_per_buyer || 50)));
    }
    return map;
  }, [listings]);

  const groups = useMemo(() => {
    const map = new Map<
      string,
      { seller_id: string; seller_name: string; region: ListingRegion; subtotal: number; entries: CartEntry[] }
    >();
    for (const entry of items) {
      let group = map.get(entry.seller_id);
      if (!group) {
        group = {
          seller_id: entry.seller_id,
          seller_name: entry.seller_name,
          region: entry.region,
          subtotal: 0,
          entries: [],
        };
        map.set(entry.seller_id, group);
      }
      group.entries.push(entry);
      group.subtotal += entry.price * entry.quantity;
    }
    return Array.from(map.values());
  }, [items]);

  function handleDragOver(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!dragActive) setDragActive(true);
  }

  function handleDragLeave(e: DragEvent<HTMLElement>) {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDragActive(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    setDragActive(false);
    const listingId = e.dataTransfer.getData("text/x-injera-listing-id") || e.dataTransfer.getData("text/plain");
    if (!listingId) return;
    const found = listings.find((l) => l.id === listingId);
    if (!found || found.stock_qty <= 0) return;
    addItem(found, 1);
  }

  return (
    <aside
      aria-label="Shopping cart"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex flex-col rounded-3xl border-2 p-4 transition-colors ${
        dragActive
          ? "border-dashed border-accent bg-accent/10 shadow-lg"
          : "border-foreground/12 bg-surface"
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-foreground/12 pb-3">
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" className="h-5 w-5 text-accent" aria-hidden="true">
            <circle cx="8" cy="21" r="1" />
            <circle cx="19" cy="21" r="1" />
            <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
          </svg>
          <h2 className="text-base font-bold tracking-tight">
            Your Cart
            <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-accent-ink">
              {itemCount}
            </span>
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="text-xs font-semibold text-foreground/60 hover:text-foreground cursor-pointer"
            >
              Clear
            </button>
          )}
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close cart"
              className="rounded-full border border-foreground/20 px-2.5 py-1 text-xs font-semibold lg:hidden cursor-pointer"
            >
              Done
            </button>
          )}
        </div>
      </div>

      {/* Drop hint */}
      <div
        className={`mt-3 rounded-2xl border border-dashed px-3 py-2.5 text-center text-xs transition-colors ${
          dragActive
            ? "border-accent bg-accent/15 font-semibold text-foreground"
            : "border-foreground/20 bg-background/60 text-foreground/65"
        }`}
      >
        {dragActive ? "Drop item here to add it to your cart!" : "Drag any item card here to add it"}
      </div>

      {items.length === 0 ? (
        <div className="py-10 text-center text-sm text-foreground/60">
          Your cart is empty.
          <br />
          Drag items here or tap <span className="font-semibold text-foreground">+ Add</span>.
        </div>
      ) : (
        <div className="mt-4 space-y-4 overflow-y-auto lg:max-h-[55vh]">
          {groups.map((group) => (
            <div
              key={group.seller_id}
              className="rounded-2xl border border-foreground/10 bg-background p-3 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <Link
                  href={`/store?id=${encodeURIComponent(group.seller_id)}`}
                  className="truncate font-bold hover:text-accent"
                >
                  {group.seller_name}
                </Link>
                <span className="font-mono font-bold text-accent">
                  {formatListingPrice(group.subtotal, group.region)}
                </span>
              </div>

              <ul className="space-y-2.5">
                {group.entries.map((entry) => {
                  const maxAllowed =
                    limitsById.get(entry.listing_id) ??
                    Math.min(entry.stock_qty, Math.max(1, entry.max_per_buyer || 50));
                  const atMax = maxAllowed > 0 && entry.quantity >= maxAllowed;
                  return (
                    <li key={entry.listing_id} className="flex items-start gap-2.5 text-xs">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={entry.image_url || getCategoryFallbackImage(entry.category)}
                        alt=""
                        className="h-11 w-11 shrink-0 rounded-xl object-cover bg-surface"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{entry.title}</p>
                        <p className="text-foreground/60">
                          {formatListingPrice(entry.price, entry.region)} / {entry.unit}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1 rounded-full border border-foreground/20 px-1.5 py-0.5">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${entry.title}`}
                              onClick={() => updateQty(entry.listing_id, entry.quantity - 1)}
                              className="h-5 w-5 rounded-full hover:bg-surface font-bold cursor-pointer"
                            >
                              −
                            </button>
                            <span className="w-5 text-center font-mono font-semibold">
                              {entry.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={atMax}
                              aria-label={`Increase quantity of ${entry.title}`}
                              onClick={() => updateQty(entry.listing_id, entry.quantity + 1, maxAllowed)}
                              className="h-5 w-5 rounded-full hover:bg-surface font-bold disabled:opacity-35 cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(entry.listing_id)}
                            className="text-[11px] font-semibold text-foreground/55 hover:text-foreground cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}

      <Link
        href="/checkout"
        onClick={onCloseMobile}
        className={`mt-4 inline-flex w-full items-center justify-center rounded-full px-5 py-3 text-sm font-semibold transition-opacity ${
          items.length === 0
            ? "pointer-events-none bg-foreground/15 text-foreground/45"
            : "bg-accent text-accent-ink hover:opacity-90"
        }`}
      >
        Checkout ({itemCount})
      </Link>
    </aside>
  );
}
