import Link from "next/link";
import { InjeraIcon } from "@/components/InjeraLogo";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-16 text-center text-foreground">
      <InjeraIcon className="h-20 w-20" />
      <p className="mt-6 font-mono text-xs font-bold uppercase tracking-[0.2em] text-accent">
        404 · Page not found
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
        That plate isn&apos;t on the table
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-foreground/72">
        The page you&apos;re looking for may have moved, sold out, or never existed.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/home"
          className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:opacity-90"
        >
          Back to Home
        </Link>
        <Link
          href="/shop"
          className="rounded-full border border-foreground/20 bg-surface px-6 py-3 text-sm font-semibold hover:border-accent"
        >
          Browse Shop
        </Link>
      </div>
    </div>
  );
}
