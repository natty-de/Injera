export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="flex items-center gap-3">
        <span
          className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-accent text-xl font-semibold text-white"
          aria-hidden="true"
        >
          I
        </span>
        <span className="text-3xl font-semibold tracking-tight text-foreground">
          Injera
        </span>
      </div>
    </main>
  );
}
