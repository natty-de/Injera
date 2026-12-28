export type ThemeMode = "light" | "dark";

export interface ModePalette {
  bg: string;
  fg: string;
  accent: string;
}

export interface ThemePalette {
  light: ModePalette;
  dark: ModePalette;
}

export const THEME_STORAGE_KEY = "injera-theme";
export const PALETTE_STORAGE_KEY = "injera-palette";

export const DEFAULT_PALETTE: ThemePalette = {
  light: {
    bg: "#FBF8F3",
    fg: "#231914",
    accent: "#B84422",
  },
  dark: {
    bg: "#14100E",
    fg: "#F5EFE6",
    accent: "#E09A3E",
  },
};

export function isValidHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function normalizeHex(value: string): string | null {
  const trimmed = value.trim().toUpperCase();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  return isValidHex(withHash) ? withHash : null;
}

export function getEffectiveTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  const saved = document.documentElement.dataset.theme;
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function setEffectiveTheme(mode: ThemeMode) {
  document.documentElement.dataset.theme = mode;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors (e.g. restricted private browsing).
  }
}

export function loadPalette(): ThemePalette {
  if (typeof window === "undefined") return DEFAULT_PALETTE;
  try {
    const raw = localStorage.getItem(PALETTE_STORAGE_KEY);
    if (!raw) return DEFAULT_PALETTE;
    const parsed = JSON.parse(raw) as Partial<{
      light: Partial<ModePalette>;
      dark: Partial<ModePalette>;
    }>;

    const readMode = (
      input: Partial<ModePalette> | undefined,
      fallback: ModePalette
    ): ModePalette => ({
      bg: input?.bg && isValidHex(input.bg) ? input.bg.toUpperCase() : fallback.bg,
      fg: input?.fg && isValidHex(input.fg) ? input.fg.toUpperCase() : fallback.fg,
      accent:
        input?.accent && isValidHex(input.accent)
          ? input.accent.toUpperCase()
          : fallback.accent,
    });

    return {
      light: readMode(parsed.light, DEFAULT_PALETTE.light),
      dark: readMode(parsed.dark, DEFAULT_PALETTE.dark),
    };
  } catch {
    return DEFAULT_PALETTE;
  }
}

export function applyPaletteToRoot(palette: ThemePalette) {
  const root = document.documentElement;
  root.style.setProperty("--light-bg", palette.light.bg);
  root.style.setProperty("--light-fg", palette.light.fg);
  root.style.setProperty("--light-accent", palette.light.accent);
  root.style.setProperty("--dark-bg", palette.dark.bg);
  root.style.setProperty("--dark-fg", palette.dark.fg);
  root.style.setProperty("--dark-accent", palette.dark.accent);
}

export function savePalette(palette: ThemePalette) {
  applyPaletteToRoot(palette);
  try {
    localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(palette));
  } catch {
    // Ignore storage errors.
  }
}

export function resetPalette(): ThemePalette {
  const root = document.documentElement;
  root.style.removeProperty("--light-bg");
  root.style.removeProperty("--light-fg");
  root.style.removeProperty("--light-accent");
  root.style.removeProperty("--dark-bg");
  root.style.removeProperty("--dark-fg");
  root.style.removeProperty("--dark-accent");
  try {
    localStorage.removeItem(PALETTE_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
  return {
    light: { ...DEFAULT_PALETTE.light },
    dark: { ...DEFAULT_PALETTE.dark },
  };
}

export function isDefaultPalette(palette: ThemePalette): boolean {
  return (
    palette.light.bg === DEFAULT_PALETTE.light.bg &&
    palette.light.fg === DEFAULT_PALETTE.light.fg &&
    palette.light.accent === DEFAULT_PALETTE.light.accent &&
    palette.dark.bg === DEFAULT_PALETTE.dark.bg &&
    palette.dark.fg === DEFAULT_PALETTE.dark.fg &&
    palette.dark.accent === DEFAULT_PALETTE.dark.accent
  );
}
