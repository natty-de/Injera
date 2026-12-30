"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  DEFAULT_PALETTE,
  getEffectiveTheme,
  isDefaultPalette,
  loadPalette,
  normalizeHex,
  resetPalette,
  savePalette,
  setEffectiveTheme,
  type ModePalette,
  type ThemeMode,
  type ThemePalette,
} from "@/lib/theme";

const COLOR_FIELDS: { key: keyof ModePalette; label: string; hint: string }[] = [
  { key: "bg", label: "Background", hint: "Page canvas" },
  { key: "fg", label: "Text & Outline", hint: "Wordmark & ring" },
  { key: "accent", label: "Accent", hint: "Injera fill" },
];

export function SettingsMenu() {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ThemeMode>("light");
  const [editingMode, setEditingMode] = useState<ThemeMode>("light");
  const [palette, setPalette] = useState<ThemePalette>(DEFAULT_PALETTE);
  const [hexDrafts, setHexDrafts] = useState<Record<keyof ModePalette, string>>({
    bg: DEFAULT_PALETTE.light.bg,
    fg: DEFAULT_PALETTE.light.fg,
    accent: DEFAULT_PALETTE.light.accent,
  });

  const wrapperRef = useRef<HTMLDivElement>(null);

  function syncDrafts(nextPalette: ThemePalette, targetMode: ThemeMode) {
    setHexDrafts({
      bg: nextPalette[targetMode].bg,
      fg: nextPalette[targetMode].fg,
      accent: nextPalette[targetMode].accent,
    });
  }

  function handleOpenToggle() {
    if (!open) {
      const currentMode = getEffectiveTheme();
      const loadedPalette = loadPalette();
      setMode(currentMode);
      setEditingMode(currentMode);
      setPalette(loadedPalette);
      syncDrafts(loadedPalette, currentMode);
    }
    setOpen((prev) => !prev);
  }

  // Close panel on outside click or Escape key.
  useEffect(() => {
    if (!open) return;

    function handleOutside(event: MouseEvent) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function handleModeSwitch(next: ThemeMode) {
    setMode(next);
    setEditingMode(next);
    setEffectiveTheme(next);
    syncDrafts(palette, next);
  }

  function handleTabSwitch(target: ThemeMode) {
    setEditingMode(target);
    // Also preview that mode so color tweaks show up live right away.
    setMode(target);
    setEffectiveTheme(target);
    syncDrafts(palette, target);
  }

  function updateColor(key: keyof ModePalette, value: string) {
    const upper = value.toUpperCase();
    const nextPalette: ThemePalette = {
      light: { ...palette.light },
      dark: { ...palette.dark },
    };
    nextPalette[editingMode][key] = upper;
    setPalette(nextPalette);
    setHexDrafts((prev) => ({ ...prev, [key]: upper }));
    savePalette(nextPalette);
  }

  function handleHexInput(key: keyof ModePalette, raw: string) {
    setHexDrafts((prev) => ({ ...prev, [key]: raw.toUpperCase() }));
    const valid = normalizeHex(raw);
    if (valid) {
      updateColor(key, valid);
    }
  }

  function handleHexBlur(key: keyof ModePalette) {
    const valid = normalizeHex(hexDrafts[key]);
    setHexDrafts((prev) => ({
      ...prev,
      [key]: valid ?? palette[editingMode][key],
    }));
  }

  function handleReset() {
    const defaults = resetPalette();
    setPalette(defaults);
    syncDrafts(defaults, editingMode);
  }

  const activeColors = palette[editingMode];
  const hasCustomColors = !isDefaultPalette(palette);

  return (
    <div ref={wrapperRef} className="fixed top-5 right-5 z-40">
      {/* Settings gear button */}
      <button
        type="button"
        onClick={handleOpenToggle}
        aria-label="Open settings"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Settings"
        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-foreground/20 bg-background text-foreground transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-5 w-5 transition-transform duration-300 ${
            open ? "rotate-45" : "rotate-0"
          }`}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </svg>
      </button>

      {/* Settings popover */}
      {open && (
        <div
          role="dialog"
          aria-label="Settings"
          className="absolute right-0 mt-3 w-76 rounded-2xl border border-foreground/20 bg-background p-4 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              Settings
            </h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close settings"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-foreground/70 transition-colors hover:bg-foreground/10 hover:text-foreground cursor-pointer"
            >
              ✕
            </button>
          </div>

          {/* Appearance toggle (Light / Dark) */}
          <div className="mt-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground/65">
              Appearance
            </p>
            <div
              role="group"
              aria-label="Appearance mode"
              className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-foreground/15 p-1"
            >
              <button
                type="button"
                onClick={() => handleModeSwitch("light")}
                aria-pressed={mode === "light"}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === "light"
                    ? "bg-foreground text-background"
                    : "text-foreground/75 hover:bg-foreground/8 hover:text-foreground"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                </svg>
                Light
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch("dark")}
                aria-pressed={mode === "dark"}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === "dark"
                    ? "bg-foreground text-background"
                    : "text-foreground/75 hover:bg-foreground/8 hover:text-foreground"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                >
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
                Dark
              </button>
            </div>
          </div>

          {/* Language switch (English / Amharic) */}
          <div className="mt-4 border-t border-foreground/12 pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground/65">
              {t("lang.label")}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-foreground/15 p-1">
              {(["en", "am"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLocale(code)}
                  aria-pressed={locale === code}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    locale === code
                      ? "bg-foreground text-background"
                      : "text-foreground/75 hover:bg-foreground/8 hover:text-foreground"
                  }`}
                >
                  {code === "en" ? "English" : "አማርኛ"}
                </button>
              ))}
            </div>
          </div>

          {/* Theme colors editor */}
          <div className="mt-5 border-t border-foreground/12 pt-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground/65">
                Theme Colors
              </p>
              <div className="inline-flex rounded-full border border-foreground/15 p-0.5 text-[11px] font-semibold">
                {(["light", "dark"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => handleTabSwitch(tab)}
                    aria-pressed={editingMode === tab}
                    className={`rounded-full px-2.5 py-0.5 capitalize transition-colors cursor-pointer ${
                      editingMode === tab
                        ? "bg-accent text-accent-ink"
                        : "text-foreground/70 hover:text-foreground"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 space-y-2.5">
              {COLOR_FIELDS.map((field) => (
                <div
                  key={`${editingMode}-${field.key}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-foreground/12 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <label
                      className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full border border-foreground/25 cursor-pointer"
                      style={{ backgroundColor: activeColors[field.key] }}
                      title={`Pick ${editingMode} ${field.label.toLowerCase()} color`}
                    >
                      <input
                        type="color"
                        value={activeColors[field.key]}
                        onChange={(e) => updateColor(field.key, e.target.value)}
                        aria-label={`${editingMode} ${field.label} color picker`}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground leading-tight">
                        {field.label}
                      </p>
                      <p className="text-[11px] text-foreground/60 leading-tight">
                        {field.hint}
                      </p>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={hexDrafts[field.key]}
                    onChange={(e) => handleHexInput(field.key, e.target.value)}
                    onBlur={() => handleHexBlur(field.key)}
                    maxLength={7}
                    spellCheck={false}
                    aria-label={`${editingMode} ${field.label} hex code`}
                    className="w-20 rounded-lg border border-foreground/15 bg-transparent px-2 py-1 text-right font-mono text-xs font-medium text-foreground focus:border-accent focus:outline-none"
                  />
                </div>
              ))}
            </div>

            {/* Footer reset action */}
            <div className="mt-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1" aria-hidden="true">
                <span
                  className="h-3.5 w-3.5 rounded-full border border-foreground/25"
                  style={{ backgroundColor: activeColors.bg }}
                />
                <span
                  className="h-3.5 w-3.5 rounded-full border border-foreground/25"
                  style={{ backgroundColor: activeColors.fg }}
                />
                <span
                  className="h-3.5 w-3.5 rounded-full border border-foreground/25"
                  style={{ backgroundColor: activeColors.accent }}
                />
              </div>

              <button
                type="button"
                onClick={handleReset}
                disabled={!hasCustomColors}
                className="text-xs font-semibold text-foreground/75 underline underline-offset-4 transition-opacity hover:text-foreground disabled:cursor-default disabled:opacity-40 disabled:no-underline cursor-pointer"
              >
                Reset defaults
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
