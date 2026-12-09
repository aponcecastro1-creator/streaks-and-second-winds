import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { HabitFormValues, HabitWithChecks } from "./habits-api";

const CACHE_PREFIX = "balance:offline:habits:";
const QUEUE_PREFIX = "balance:offline:queue:";

export type OfflineMutation =
  | {
      id: string;
      type: "createHabit";
      localId: string;
      values: HabitFormValues;
      start_date: string;
      created_at: string;
      user_id: string;
    }
  | {
      id: string;
      type: "updateHabit";
      habitId: string;
      values: HabitFormValues;
    }
  | {
      id: string;
      type: "deleteHabit";
      habitId: string;
    }
  | {
      id: string;
      type: "toggleCheck";
      habitId: string;
      date: string;
      nextChecked: boolean;
    };

let activeSync: Promise<number> | null = null;

function uid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `offline-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isOfflineOrNetworkError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String((error as { message: unknown }).message)
        : "";
  return /failed to fetch|networkerror|network request failed|load failed|fetch|timeout|econnrefused/i.test(
    message,
  );
}

export async function getCurrentUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  } catch {
    return null;
  }
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function readOfflineHabits(userId: string): HabitWithChecks[] {
  return readJson<HabitWithChecks[]>(`${CACHE_PREFIX}${userId}`, []);
}

export function saveOfflineHabits(userId: string, habits: HabitWithChecks[]): void {
  writeJson(`${CACHE_PREFIX}${userId}`, habits);
}

export function readOfflineQueue(userId: string): OfflineMutation[] {
  return readJson<OfflineMutation[]>(`${QUEUE_PREFIX}${userId}`, []);
}

function saveOfflineQueue(userId: string, queue: OfflineMutation[]): void {
  writeJson(`${QUEUE_PREFIX}${userId}`, queue);
}

export function notifyOfflineQueued(): void {
  toast.info("Guardado sin conexión. Se sincronizará cuando vuelva internet.", {
    id: "balance-offline-queued",
  });
}

export function createHabitOffline(
  userId: string,
  values: HabitFormValues,
  startDate: string,
): HabitWithChecks {
  const localId = uid();
  const createdAt = new Date().toISOString();
  const habit: HabitWithChecks = {
    id: localId,
    user_id: userId,
    name: values.name,
    identity_label: values.identity_label,
    counterpart_label: values.counterpart_label,
    goal_days: values.goal_days,
    icon: values.icon,
    consequences: values.consequences,
    start_date: startDate,
    created_at: createdAt,
    habit_checks: [],
  };

  const habits = [...readOfflineHabits(userId), habit];
  saveOfflineHabits(userId, habits);

  const queue = readOfflineQueue(userId);
  queue.push({
    id: uid(),
    type: "createHabit",
    localId,
    values,
    start_date: startDate,
    created_at: createdAt,
    user_id: userId,
  });
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
  return habit;
}

export function updateHabitOffline(userId: string, habitId: string, values: HabitFormValues): void {
  const habits = readOfflineHabits(userId).map((h) => (h.id === habitId ? { ...h, ...values } : h));
  saveOfflineHabits(userId, habits);

  const queue = readOfflineQueue(userId);
  const createIndex = queue.findIndex((op) => op.type === "createHabit" && op.localId === habitId);
  if (createIndex !== -1) {
    const existing = queue[createIndex];
    if (existing.type === "createHabit") {
      queue[createIndex] = { ...existing, values };
    }
  } else {
    queue.push({ id: uid(), type: "updateHabit", habitId, values });
  }
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
}

export function deleteHabitOffline(userId: string, habitId: string): void {
  const habits = readOfflineHabits(userId).filter((h) => h.id !== habitId);
  saveOfflineHabits(userId, habits);

  let queue = readOfflineQueue(userId);
  const wasCreatedOffline = queue.some((op) => op.type === "createHabit" && op.localId === habitId);
  queue = queue.filter((op) => {
    if (op.type === "createHabit") return op.localId !== habitId;
    return op.habitId !== habitId;
  });

  if (!wasCreatedOffline) {
    queue.push({ id: uid(), type: "deleteHabit", habitId });
  }
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
}

export function toggleCheckOffline(
  userId: string,
  habitId: string,
  date: string,
  nextChecked: boolean,
): void {
  const habits = readOfflineHabits(userId).map((habit) => {
    if (habit.id !== habitId) return habit;
    const filtered = habit.habit_checks.filter((c) => c.check_date !== date);
    return {
      ...habit,
      habit_checks: nextChecked ? [...filtered, { check_date: date }] : filtered,
    };
  });
  saveOfflineHabits(userId, habits);

  const queue = readOfflineQueue(userId).filter(
    (op) => !(op.type === "toggleCheck" && op.habitId === habitId && op.date === date),
  );
  queue.push({ id: uid(), type: "toggleCheck", habitId, date, nextChecked });
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
}

function replaceHabitIdInQueueAndCache(userId: string, oldId: string, newId: string): void {
  const habits = readOfflineHabits(userId).map((h) => (h.id === oldId ? { ...h, id: newId } : h));
  saveOfflineHabits(userId, habits);

  const queue = readOfflineQueue(userId).map((op) => {
    if (op.type === "createHabit") return op;
    return op.habitId === oldId ? { ...op, habitId: newId } : op;
  });
  saveOfflineQueue(userId, queue);
}

export async function syncOfflineQueue(queryClient?: QueryClient): Promise<number> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return 0;
  if (activeSync) return activeSync;

  activeSync = (async () => {
    const userId = await getCurrentUserId();
    if (!userId) return 0;

    let syncedCount = 0;

    while (true) {
      const queue = readOfflineQueue(userId);
      const op = queue[0];
      if (!op) break;

      try {
        if (op.type === "createHabit") {
          const { data, error } = await supabase
            .from("habits")
            .insert({ ...op.values, start_date: op.start_date })
            .select("id")
            .single();
          if (error) throw error;
          if (data?.id && data.id !== op.localId) {
            replaceHabitIdInQueueAndCache(userId, op.localId, data.id);
          }
        } else if (op.type === "updateHabit") {
          const { error } = await supabase.from("habits").update(op.values).eq("id", op.habitId);
          if (error) throw error;
        } else if (op.type === "deleteHabit") {
          const { error } = await supabase.from("habits").delete().eq("id", op.habitId);
          if (error) throw error;
        } else if (op.type === "toggleCheck") {
          if (op.nextChecked) {
            const { error } = await supabase
              .from("habit_checks")
              .insert({ habit_id: op.habitId, check_date: op.date })
              .select("check_date")
              .single();
            if (error && error.code !== "23505") throw error;
          } else {
            const { error } = await supabase
              .from("habit_checks")
              .delete()
              .eq("habit_id", op.habitId)
              .eq("check_date", op.date);
            if (error) throw error;
          }
        }

        const remaining = readOfflineQueue(userId).filter((item) => item.id !== op.id);
        saveOfflineQueue(userId, remaining);
        syncedCount += 1;
      } catch (error) {
        if (isOfflineOrNetworkError(error)) {
          break;
        }
        console.error("[OfflineSync] Dropping failed operation", op, error);
        const remaining = readOfflineQueue(userId).filter((item) => item.id !== op.id);
        saveOfflineQueue(userId, remaining);
      }
    }

    if (syncedCount > 0) {
      if (queryClient) {
        await queryClient.invalidateQueries({ queryKey: ["habits"] });
      }
      toast.success(
        syncedCount === 1
          ? "1 cambio sincronizado con la nube"
          : `${syncedCount} cambios sincronizados con la nube`,
      );
    }

    return syncedCount;
  })().finally(() => {
    activeSync = null;
  });

  return activeSync;
}

export function registerOfflineSyncListener(queryClient: QueryClient): () => void {
  if (typeof window === "undefined") return () => {};

  const triggerSync = () => {
    void syncOfflineQueue(queryClient);
  };

  window.addEventListener("online", triggerSync);
  triggerSync();

  let active = true;
  const appListenerPromise = Capacitor.isNativePlatform()
    ? App.addListener("appStateChange", ({ isActive }) => {
        if (active && isActive) triggerSync();
      })
    : null;

  return () => {
    active = false;
    window.removeEventListener("online", triggerSync);
    if (appListenerPromise) {
      void appListenerPromise.then((handle) => handle.remove());
    }
  };
}