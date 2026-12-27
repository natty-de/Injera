const LAUNCH_REGIONS = [
  {
    code: "UK",
    name: "United Kingdom",
    currency: "GBP (£)",
    note: "London, Manchester, Birmingham & more",
  },
  {
    code: "KR",
    name: "South Korea",
    currency: "KRW (₩)",
    note: "Seoul, Itaewon, Suwon & more",
  },
];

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

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-16">
        <div className="max-w-2xl">
          <p className="text-sm font-medium uppercase tracking-[0.16em] text-accent">
            Ethiopian Diaspora Marketplace
          </p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            Home, closer to wherever you live.
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-muted">
            Injera is a community marketplace for Ethiopians living abroad —
            starting in the United Kingdom and South Korea.
          </p>
        </div>

        <section
          aria-label="Launch regions"
          className="mt-12 grid gap-4 sm:grid-cols-2 max-w-2xl"
        >
          {LAUNCH_REGIONS.map((region) => (
            <div
              key={region.code}
              className="rounded-2xl border border-border bg-surface p-5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold tracking-wider text-accent">
                  {region.code}
                </span>
                <span className="text-xs text-muted">{region.currency}</span>
              </div>
              <h2 className="mt-3 text-base font-semibold">{region.name}</h2>
              <p className="mt-1 text-sm text-muted">{region.note}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-6 py-5 text-xs text-muted">
          <span>Injera (working name)</span>
          <span>Step 1 complete · Building one piece at a time</span>
        </div>
      </footer>
    </div>
  );
}
