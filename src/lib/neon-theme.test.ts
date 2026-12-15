import { describe, expect, it } from "vitest";
import {
  applyNeonTheme,
  clearActiveNeonTheme,
  DEFAULT_NEON_THEME,
  NEON_THEMES,
  resolveNeonTheme,
  saveNeonTheme,
} from "./neon-theme";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe("neon theme preferences", () => {
  it("exposes the 4 requested neon options with lime as default", () => {
    expect(DEFAULT_NEON_THEME).toBe("lime");
    expect(NEON_THEMES.map((t) => t.id)).toEqual(["lime", "cyan", "purple", "yellow"]);
  });

  it("persists per-user theme and falls back to user metadata when local storage is empty", () => {
    const storage = createMemoryStorage();

    expect(resolveNeonTheme("user-1", null, storage)).toBe("lime");

    saveNeonTheme("purple", "user-1", storage);
    expect(resolveNeonTheme("user-1", null, storage)).toBe("purple");
    expect(resolveNeonTheme(null, null, storage)).toBe("purple");

    expect(resolveNeonTheme("user-2", { neon_theme: "cyan" }, storage)).toBe("cyan");
    expect(resolveNeonTheme("user-2", null, storage)).toBe("cyan");

    clearActiveNeonTheme(storage);
    expect(resolveNeonTheme(null, null, storage)).toBe("lime");
    expect(resolveNeonTheme("user-1", null, storage)).toBe("purple");
  });

  it("applies and clears data-neon-theme on documentElement", () => {
    applyNeonTheme("yellow");
    expect(document.documentElement.getAttribute("data-neon-theme")).toBe("yellow");

    applyNeonTheme("lime");
    expect(document.documentElement.getAttribute("data-neon-theme")).toBeNull();
  });
});
