import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { User } from "@supabase/supabase-js";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { normalizeHabitPriority } from "./habit-priority";
import type { HabitFormValues, HabitWithChecks } from "./habits-api";
import { readHabitTrash } from "./habit-trash";

export type FocusMode = "timer" | "stopwatch";
export type FocusSessionRow = Database["public"]["Tables"]["focus_sessions"]["Row"];

const CACHE_PREFIX = "balance:offline:habits:";
const FOCUS_CACHE_PREFIX = "balance:offline:focus:";
const QUEUE_PREFIX = "balance:offline:queue:";
const SESSION_USER_KEY = "balance:offline:session-user";

const VALID_MUTATION_TYPES = new Set<string>([
  "createHabit",
  "updateHabit",
  "deleteHabit",
  "toggleCheck",
  "createFocusSession",
  "deleteFocusSession",
]);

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
    }
  | {
      id: string;
      type: "createFocusSession";
      localId: string;
      habit_id: string | null;
      duration_seconds: number;
      mode: FocusMode;
      label: string | null;
      completed_at: string;
      user_id: string;
    }
  | {
      id: string;
      type: "deleteFocusSession";
      sessionId: string;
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
  if (typeof error === "object" && error !== null) {
    const name = "name" in error ? String((error as { name: unknown }).name) : "";
    if (name === "AbortError" || name === "TimeoutError" || name === "AuthRetryableFetchError") {
      return true;
    }
    if ("status" in error && (error as { status: unknown }).status === 0) {
      return true;
    }
  }
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String((error as { message: unknown }).message)
        : "";
  return /failed to fetch|networkerror|network request failed|load failed|fetch|timeout|timed out|abort|econnrefused|err_internet|err_name_not_resolved|offline/i.test(
    message,
  );
}

function isValidCachedUser(value: unknown): value is User {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { id?: unknown }).id === "string" &&
    (value as { id: string }).id.length > 0
  );
}

export function readCachedAuthUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const directRaw = window.localStorage.getItem(SESSION_USER_KEY);
    if (directRaw) {
      const parsed = JSON.parse(directRaw) as unknown;
      if (isValidCachedUser(parsed)) return parsed;
    }

    // Fallback: migrate an existing Supabase session persisted before this update.
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !/^sb-.*-auth-token$/.test(key)) continue;
      const tokenRaw = window.localStorage.getItem(key);
      if (!tokenRaw) continue;
      const parsed = JSON.parse(tokenRaw) as {
        user?: unknown;
        currentSession?: { user?: unknown };
      };
      const candidate = parsed?.user ?? parsed?.currentSession?.user;
      if (isValidCachedUser(candidate)) {
        writeJson(SESSION_USER_KEY, candidate);
        return candidate;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function saveCachedAuthUser(user: User | null): void {
  if (typeof window === "undefined") return;
  if (!isValidCachedUser(user)) {
    clearCachedAuthUser();
    return;
  }
  writeJson(SESSION_USER_KEY, user);
}

export function clearCachedAuthUser(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_USER_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function getCachedUserIdSync(): string | null {
  return readCachedAuthUser()?.id ?? null;
}

export async function getCurrentUserId(): Promise<string | null> {
  const cachedId = getCachedUserIdSync();
  if (cachedId) return cachedId;
  if (typeof navigator !== "undefined" && !navigator.onLine) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user ?? null;
    if (user) {
      saveCachedAuthUser(user);
      return user.id;
    }
    return null;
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

export function hasOfflineHabitsCache(userId: string): boolean {
  if (typeof window === "undefined" || !userId) return false;
  try {
    return window.localStorage.getItem(`${CACHE_PREFIX}${userId}`) !== null;
  } catch {
    return false;
  }
}

export function hasOfflineFocusCache(userId: string): boolean {
  if (typeof window === "undefined" || !userId) return false;
  try {
    return window.localStorage.getItem(`${FOCUS_CACHE_PREFIX}${userId}`) !== null;
  } catch {
    return false;
  }
}

export function readOfflineHabits(userId: string): HabitWithChecks[] {
  return readJson<HabitWithChecks[]>(`${CACHE_PREFIX}${userId}`, []).map((habit) => ({
    ...habit,
    priority: normalizeHabitPriority(habit.priority),
  }));
}

export function saveOfflineHabits(userId: string, habits: HabitWithChecks[]): void {
  writeJson(`${CACHE_PREFIX}${userId}`, habits);
}

export function readOfflineFocusSessions(userId: string): FocusSessionRow[] {
  return readJson<FocusSessionRow[]>(`${FOCUS_CACHE_PREFIX}${userId}`, []);
}

export function saveOfflineFocusSessions(userId: string, sessions: FocusSessionRow[]): void {
  writeJson(`${FOCUS_CACHE_PREFIX}${userId}`, sessions);
}

export function readOfflineQueue(userId: string): OfflineMutation[] {
  const raw = readJson<OfflineMutation[]>(`${QUEUE_PREFIX}${userId}`, []);
  return raw.filter((op) =>
    Boolean(op && typeof op.type === "string" && VALID_MUTATION_TYPES.has(op.type)),
  );
}

export function hasPendingOfflineOperations(userId: string): boolean {
  return readOfflineQueue(userId).length > 0;
}

function saveOfflineQueue(userId: string, queue: OfflineMutation[]): void {
  writeJson(`${QUEUE_PREFIX}${userId}`, queue);
}

export function hydrateQueryCacheFromOffline(queryClient: QueryClient, userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  if (queryClient.getQueryData(["habits"]) === undefined && hasOfflineHabitsCache(userId)) {
    queryClient.setQueryData(["habits"], readOfflineHabits(userId), { updatedAt: 0 });
  }
  if (queryClient.getQueryData(["focus-sessions"]) === undefined && hasOfflineFocusCache(userId)) {
    queryClient.setQueryData(["focus-sessions"], readOfflineFocusSessions(userId), {
      updatedAt: 0,
    });
  }
  if (queryClient.getQueryData(["habits-trash"]) === undefined) {
    queryClient.setQueryData(["habits-trash"], readHabitTrash(userId), { updatedAt: 0 });
  }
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
    priority: normalizeHabitPriority(values.priority),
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

export function restoreHabitOffline(userId: string, source: HabitWithChecks): HabitWithChecks {
  const localId = uid();
  const checkDates = Array.from(new Set(source.habit_checks.map((c) => c.check_date)));
  const values: HabitFormValues = {
    name: source.name,
    identity_label: source.identity_label,
    counterpart_label: source.counterpart_label,
    goal_days: source.goal_days,
    icon: source.icon,
    consequences: source.consequences,
    priority: normalizeHabitPriority(source.priority),
  };
  const restored: HabitWithChecks = {
    id: localId,
    user_id: userId,
    ...values,
    start_date: source.start_date,
    created_at: source.created_at,
    habit_checks: checkDates.map((check_date) => ({ check_date })),
  };

  const habits = [...readOfflineHabits(userId), restored];
  saveOfflineHabits(userId, habits);

  const queue = readOfflineQueue(userId);
  queue.push({
    id: uid(),
    type: "createHabit",
    localId,
    values,
    start_date: source.start_date,
    created_at: source.created_at,
    user_id: userId,
  });
  for (const date of checkDates) {
    queue.push({
      id: uid(),
      type: "toggleCheck",
      habitId: localId,
      date,
      nextChecked: true,
    });
  }
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();

  return restored;
}

export function updateHabitOffline(userId: string, habitId: string, values: HabitFormValues): void {
  const habits = readOfflineHabits(userId).map((h) => (h.id === habitId ? { ...h, ...values } : h));
  saveOfflineHabits(userId, habits);

  const queue = readOfflineQueue(userId);
  const createIndex = queue.findIndex((op) => op.type === "createHabit" && op.localId === habitId);
  if (createIndex !== -1) {
    const existing = queue[createIndex];
    if (existing?.type === "createHabit") {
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

  const sessions = readOfflineFocusSessions(userId).map((s) =>
    s.habit_id === habitId ? { ...s, habit_id: null } : s,
  );
  saveOfflineFocusSessions(userId, sessions);

  let queue = readOfflineQueue(userId);
  const wasCreatedOffline = queue.some((op) => op.type === "createHabit" && op.localId === habitId);
  queue = queue
    .filter((op) => {
      if (op.type === "createHabit") return op.localId !== habitId;
      if (op.type === "updateHabit" || op.type === "deleteHabit" || op.type === "toggleCheck") {
        return op.habitId !== habitId;
      }
      return true;
    })
    .map((op) => {
      if (op.type === "createFocusSession" && op.habit_id === habitId) {
        return { ...op, habit_id: null };
      }
      return op;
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

export function createFocusSessionOffline(
  userId: string,
  input: {
    habit_id: string | null;
    duration_seconds: number;
    mode: FocusMode;
    label: string | null;
    completed_at?: string;
  },
): FocusSessionRow {
  const localId = uid();
  const completedAt = input.completed_at ?? new Date().toISOString();
  const session: FocusSessionRow = {
    id: localId,
    user_id: userId,
    habit_id: input.habit_id,
    duration_seconds: input.duration_seconds,
    mode: input.mode,
    label: input.label,
    completed_at: completedAt,
  };

  const sessions = [session, ...readOfflineFocusSessions(userId)];
  saveOfflineFocusSessions(userId, sessions);

  const queue = readOfflineQueue(userId);
  queue.push({
    id: uid(),
    type: "createFocusSession",
    localId,
    habit_id: input.habit_id,
    duration_seconds: input.duration_seconds,
    mode: input.mode,
    label: input.label,
    completed_at: completedAt,
    user_id: userId,
  });
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();

  return session;
}

export function deleteFocusSessionOffline(userId: string, sessionId: string): void {
  const sessions = readOfflineFocusSessions(userId).filter((s) => s.id !== sessionId);
  saveOfflineFocusSessions(userId, sessions);

  let queue = readOfflineQueue(userId);
  const wasCreatedOffline = queue.some(
    (op) => op.type === "createFocusSession" && op.localId === sessionId,
  );
  queue = queue.filter((op) => {
    if (op.type === "createFocusSession") return op.localId !== sessionId;
    if (op.type === "deleteFocusSession") return op.sessionId !== sessionId;
    return true;
  });
  if (!wasCreatedOffline) {
    queue.push({ id: uid(), type: "deleteFocusSession", sessionId });
  }
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
}

function replaceHabitIdInQueueAndCache(userId: string, oldId: string, newId: string): void {
  const habits = readOfflineHabits(userId).map((h) => (h.id === oldId ? { ...h, id: newId } : h));
  saveOfflineHabits(userId, habits);

  const sessions = readOfflineFocusSessions(userId).map((s) =>
    s.habit_id === oldId ? { ...s, habit_id: newId } : s,
  );
  saveOfflineFocusSessions(userId, sessions);

  const queue = readOfflineQueue(userId).map((op) => {
    if (op.type === "updateHabit" || op.type === "deleteHabit" || op.type === "toggleCheck") {
      return op.habitId === oldId ? { ...op, habitId: newId } : op;
    }
    if (op.type === "createFocusSession" && op.habit_id === oldId) {
      return { ...op, habit_id: newId };
    }
    return op;
  });
  saveOfflineQueue(userId, queue);
}

function replaceFocusSessionIdInQueueAndCache(userId: string, oldId: string, newId: string): void {
  const sessions = readOfflineFocusSessions(userId).map((s) =>
    s.id === oldId ? { ...s, id: newId } : s,
  );
  saveOfflineFocusSessions(userId, sessions);

  const queue = readOfflineQueue(userId).map((op) => {
    if (op.type === "deleteFocusSession" && op.sessionId === oldId) {
      return { ...op, sessionId: newId };
    }
    return op;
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
        } else if (op.type === "createFocusSession") {
          const { data, error } = await supabase
            .from("focus_sessions")
            .insert({
              habit_id: op.habit_id,
              duration_seconds: op.duration_seconds,
              mode: op.mode,
              label: op.label,
              completed_at: op.completed_at,
            })
            .select("id")
            .single();
          if (error) throw error;
          if (data?.id && data.id !== op.localId) {
            replaceFocusSessionIdInQueueAndCache(userId, op.localId, data.id);
          }
        } else if (op.type === "deleteFocusSession") {
          const { error } = await supabase.from("focus_sessions").delete().eq("id", op.sessionId);
          if (error) throw error;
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
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["habits"] }),
          queryClient.invalidateQueries({ queryKey: ["focus-sessions"] }),
        ]);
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

  const onVisibilityChange = () => {
    if (document.visibilityState === "visible") triggerSync();
  };

  window.addEventListener("online", triggerSync);
  document.addEventListener("visibilitychange", onVisibilityChange);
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
    document.removeEventListener("visibilitychange", onVisibilityChange);
    if (appListenerPromise) {
      void appListenerPromise.then((handle) => handle.remove());
    }
  };
}
