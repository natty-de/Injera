"use client";

export function ThemeToggle() {
  function handleToggle() {
    const root = document.documentElement;
    const saved = root.dataset.theme;
    const isCurrentlyDark =
      saved === "dark" ||
      (saved !== "light" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);

    const nextTheme = isCurrentlyDark ? "light" : "dark";
    root.dataset.theme = nextTheme;

    try {
      localStorage.setItem("injera-theme", nextTheme);
    } catch {
      // Ignore storage errors (e.g. restricted private browsing).
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label="Toggle light and dark mode"
      title="Toggle theme"
      className="fixed top-5 right-5 z-40 inline-flex h-10 w-10 items-center justify-center rounded-full border border-foreground/20 bg-background text-foreground transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
    >
      {/* Sun icon (shown in dark mode) */}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="theme-icon-sun h-5 w-5"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>

      {/* Moon icon (shown in light mode) */}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="theme-icon-moon h-5 w-5"
        aria-hidden="true"
      >
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    </button>
  );
}
