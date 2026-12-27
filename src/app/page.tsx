import { MarketplaceBrowser } from "@/components/MarketplaceBrowser";
import { SAMPLE_LISTINGS } from "@/data/listings";

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border bg-surface/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white"
              aria-hidden="true"
            >
              I
            </span>
            <span className="text-lg font-semibold tracking-tight">Injera</span>
          </div>
          <span className="rounded-full border border-border px-3 py-1 text-xs font-medium text-muted">
            Early Build · UK &amp; Korea
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
        <div className="max-w-2xl">
          <p className="text-sm font-medium uppercase tracking-[0.16em] text-accent">
            Ethiopian Diaspora Marketplace
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Home, closer to wherever you live.
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted">
            Browse sample food &amp; spices, traditional goods, and mixed
            community finds across the United Kingdom and South Korea.
          </p>
        </div>

        <MarketplaceBrowser listings={SAMPLE_LISTINGS} />
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-6 py-5 text-xs text-muted">
          <span>Injera (working name)</span>
          <span>Step 2 complete · Sample listings &amp; filters</span>
        </div>
      </footer>
    </div>
  );
}
