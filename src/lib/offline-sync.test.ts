import { QueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearCachedAuthUser,
  createFocusSessionOffline,
  createHabitOffline,
  deleteHabitOffline,
  getCachedUserIdSync,
  hasOfflineFocusCache,
  hasOfflineHabitsCache,
  hasPendingOfflineOperations,
  hydrateQueryCacheFromOffline,
  isOfflineOrNetworkError,
  readCachedAuthUser,
  readOfflineFocusSessions,
  readOfflineHabits,
  readOfflineQueue,
  saveCachedAuthUser,
  saveOfflineFocusSessions,
  saveOfflineHabits,
  toggleCheckOffline,
} from "./offline-sync";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeFakeUser(id: string): User {
  return {
    id,
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-01-01T00:00:00.000Z",
    email: "demo@balance.app",
  };
}

describe("offline-sync cache & auth instant hydration", () => {
  beforeEach(() => {
    const memoryStorage = createMemoryStorage();
    Object.defineProperty(window, "localStorage", {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  });

  it("detects AbortError, TimeoutError, AuthRetryableFetchError and network failures", () => {
    expect(isOfflineOrNetworkError(new DOMException("Aborted", "AbortError"))).toBe(true);
    expect(isOfflineOrNetworkError(new DOMException("Timed out", "TimeoutError"))).toBe(true);
    expect(
      isOfflineOrNetworkError({
        name: "AuthRetryableFetchError",
        message: "Load failed",
        status: 0,
      }),
    ).toBe(true);
    expect(isOfflineOrNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(
      isOfflineOrNetworkError({ name: "AuthApiError", message: "Invalid JWT", status: 401 }),
    ).toBe(false);
  });

  it("reads and migrates cached auth user synchronously including sb-*-auth-token fallback", () => {
    const user = makeFakeUser("user-offline-1");
    expect(readCachedAuthUser()).toBeNull();
    expect(getCachedUserIdSync()).toBeNull();

    window.localStorage.setItem(
      "sb-demo-auth-token",
      JSON.stringify({ access_token: "tok", user }),
    );
    expect(readCachedAuthUser()?.id).toBe("user-offline-1");
    expect(getCachedUserIdSync()).toBe("user-offline-1");

    clearCachedAuthUser();
    window.localStorage.removeItem("sb-demo-auth-token");
    expect(readCachedAuthUser()).toBeNull();

    saveCachedAuthUser(user);
    expect(getCachedUserIdSync()).toBe("user-offline-1");
  });

  it("hydrates habits, focus sessions, and trash synchronously into QueryClient", () => {
    const userId = "user-hydrate-1";
    expect(hasOfflineHabitsCache(userId)).toBe(false);
    expect(hasOfflineFocusCache(userId)).toBe(false);

    saveOfflineHabits(userId, [
      {
        id: "h-1",
        user_id: userId,
        name: "Leer",
        identity_label: "Lector",
        counterpart_label: "Distraído",
        goal_days: 30,
        icon: "book",
        consequences: null,
        start_date: "2026-01-01",
        created_at: "2026-01-01T00:00:00.000Z",
        habit_checks: [{ check_date: "2026-01-02" }],
      },
    ]);
    saveOfflineFocusSessions(userId, [
      {
        id: "f-1",
        user_id: userId,
        habit_id: "h-1",
        duration_seconds: 1500,
        mode: "timer",
        label: "Lectura",
        completed_at: "2026-01-02T10:00:00.000Z",
      },
    ]);

    expect(hasOfflineHabitsCache(userId)).toBe(true);
    expect(hasOfflineFocusCache(userId)).toBe(true);

    const qc = new QueryClient();
    hydrateQueryCacheFromOffline(qc, userId);

    expect(qc.getQueryData(["habits"])).toHaveLength(1);
    expect(qc.getQueryData(["focus-sessions"])).toHaveLength(1);
    expect(qc.getQueryData(["habits-trash"])).toEqual([]);
  });

  it("queues offline mutations and keeps local cache updated without connection", () => {
    const userId = "user-offline-mut";
    const created = createHabitOffline(
      userId,
      {
        name: "Meditar",
        identity_label: "En calma",
        counterpart_label: "Acelerado",
        goal_days: 21,
        icon: "sparkles",
        consequences: null,
      },
      "2026-02-01",
    );

    toggleCheckOffline(userId, created.id, "2026-02-01", true);
    createFocusSessionOffline(userId, {
      habit_id: created.id,
      duration_seconds: 600,
      mode: "timer",
      label: "Respiración",
    });

    expect(readOfflineHabits(userId)[0]?.habit_checks).toEqual([{ check_date: "2026-02-01" }]);
    expect(readOfflineFocusSessions(userId)).toHaveLength(1);
    expect(hasPendingOfflineOperations(userId)).toBe(true);
    expect(readOfflineQueue(userId).map((op) => op.type)).toEqual([
      "createHabit",
      "toggleCheck",
      "createFocusSession",
    ]);

    deleteHabitOffline(userId, created.id);
    expect(readOfflineHabits(userId)).toEqual([]);
    expect(readOfflineFocusSessions(userId)[0]?.habit_id).toBeNull();
  });
});