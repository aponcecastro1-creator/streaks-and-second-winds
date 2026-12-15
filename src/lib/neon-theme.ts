import { supabase } from "@/integrations/supabase/client";

export type NeonThemeId = "lime" | "cyan" | "purple" | "yellow";

export interface NeonThemeOption {
  id: NeonThemeId;
  label: string;
  description: string;
  swatchHex: string;
  glowRgba: string;
}

export const DEFAULT_NEON_THEME: NeonThemeId = "lime";

export const NEON_THEMES: readonly NeonThemeOption[] = [
  {
    id: "lime",
    label: "Verde lima neón",
    description: "Clásico de Balance",
    swatchHex: "#baf147",
    glowRgba: "rgba(186, 241, 71, 0.55)",
  },
  {
    id: "cyan",
    label: "Cian eléctrico",
    description: "Azul neón brillante",
    swatchHex: "#00ebfa",
    glowRgba: "rgba(0, 235, 250, 0.55)",
  },
  {
    id: "purple",
    label: "Morado neón",
    description: "Violeta eléctrico intenso",
    swatchHex: "#c680ff",
    glowRgba: "rgba(198, 128, 255, 0.55)",
  },
  {
    id: "yellow",
    label: "Amarillo dorado neón",
    description: "Energía solar de alto contraste",
    swatchHex: "#ffdd00",
    glowRgba: "rgba(255, 221, 0, 0.55)",
  },
];

const THEME_USER_PREFIX = "balance:neon-theme:";
const THEME_ACTIVE_KEY = "balance:neon-theme:active";
const VALID_THEME_IDS = new Set<string>(NEON_THEMES.map((theme) => theme.id));

export function isNeonThemeId(value: unknown): value is NeonThemeId {
  return typeof value === "string" && VALID_THEME_IDS.has(value);
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function resolveNeonTheme(
  userId?: string | null,
  userMetadata?: Record<string, unknown> | null,
  storage?: StorageLike | null,
): NeonThemeId {
  const store = getStorage(storage);

  if (store && userId) {
    try {
      const saved = store.getItem(`${THEME_USER_PREFIX}${userId}`);
      if (isNeonThemeId(saved)) return saved;
    } catch {
      // Ignore storage read errors.
    }
  }

  const remoteTheme = userMetadata?.neon_theme;
  if (isNeonThemeId(remoteTheme)) {
    if (store && userId) {
      try {
        store.setItem(`${THEME_USER_PREFIX}${userId}`, remoteTheme);
        store.setItem(THEME_ACTIVE_KEY, remoteTheme);
      } catch {
        // Ignore storage write errors.
      }
    }
    return remoteTheme;
  }

  if (store && !userId) {
    try {
      const active = store.getItem(THEME_ACTIVE_KEY);
      if (isNeonThemeId(active)) return active;
    } catch {
      // Ignore storage read errors.
    }
  }

  return DEFAULT_NEON_THEME;
}

export function readNeonTheme(
  userId?: string | null,
  userMetadata?: Record<string, unknown> | null,
): NeonThemeId {
  return resolveNeonTheme(userId, userMetadata);
}

export function readActiveNeonTheme(): NeonThemeId {
  return resolveNeonTheme(null, null);
}

export function saveNeonTheme(
  theme: NeonThemeId,
  userId?: string | null,
  storage?: StorageLike | null,
): void {
  const store = getStorage(storage);
  if (!store) return;

  try {
    store.setItem(THEME_ACTIVE_KEY, theme);
    if (userId) {
      store.setItem(`${THEME_USER_PREFIX}${userId}`, theme);
    }
  } catch {
    // Storage persistence is optional.
  }
}

export function clearActiveNeonTheme(storage?: StorageLike | null): void {
  const store = getStorage(storage);
  if (!store) return;

  try {
    store.removeItem(THEME_ACTIVE_KEY);
  } catch {
    // Ignore storage cleanup errors.
  }
}

export function applyNeonTheme(theme: NeonThemeId): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === DEFAULT_NEON_THEME) {
    root.removeAttribute("data-neon-theme");
  } else {
    root.setAttribute("data-neon-theme", theme);
  }
}

export function persistNeonThemeForSession(theme: NeonThemeId, userId?: string | null): void {
  applyNeonTheme(theme);
  saveNeonTheme(theme, userId);

  if (userId && (typeof navigator === "undefined" || navigator.onLine)) {
    void supabase.auth
      .updateUser({ data: { neon_theme: theme } })
      .catch(() => {
        // Offline or transient network error; local preference remains active.
      });
  }
}