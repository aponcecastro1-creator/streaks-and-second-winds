import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { HabitFormValues, HabitWithChecks } from "./habits-api";

export type FocusMode = "timer" | "stopwatch";
export type FocusSessionRow = Database["public"]["Tables"]["focus_sessions"]["Row"];
export type FinanceTransactionType =
  | "expense_necessary"
  | "expense_impulse"
  | "income"
  | "savings";
export type FinanceTransactionRow = Database["public"]["Tables"]["finance_transactions"]["Row"];
export type FinanceSettingsRow = Database["public"]["Tables"]["finance_settings"]["Row"];

const CACHE_PREFIX = "balance:offline:habits:";
const FOCUS_CACHE_PREFIX = "balance:offline:focus:";
const FINANCE_TX_CACHE_PREFIX = "balance:offline:finance-tx:";
const FINANCE_SETTINGS_CACHE_PREFIX = "balance:offline:finance-settings:";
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
    }
  | {
      id: string;
      type: "createFinanceTx";
      localId: string;
      amount: number;
      txType: FinanceTransactionType;
      category: string;
      description: string;
      transaction_date: string;
      created_at: string;
      user_id: string;
    }
  | {
      id: string;
      type: "deleteFinanceTx";
      txId: string;
    }
  | {
      id: string;
      type: "upsertFinanceSettings";
      daily_budget: number;
      monthly_savings_goal: number;
      currency_symbol: string;
      updated_at: string;
      user_id: string;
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

export function readOfflineFocusSessions(userId: string): FocusSessionRow[] {
  return readJson<FocusSessionRow[]>(`${FOCUS_CACHE_PREFIX}${userId}`, []);
}

export function saveOfflineFocusSessions(userId: string, sessions: FocusSessionRow[]): void {
  writeJson(`${FOCUS_CACHE_PREFIX}${userId}`, sessions);
}

export function readOfflineFinanceTransactions(userId: string): FinanceTransactionRow[] {
  return readJson<FinanceTransactionRow[]>(`${FINANCE_TX_CACHE_PREFIX}${userId}`, []);
}

export function saveOfflineFinanceTransactions(
  userId: string,
  transactions: FinanceTransactionRow[],
): void {
  writeJson(`${FINANCE_TX_CACHE_PREFIX}${userId}`, transactions);
}

export function readOfflineFinanceSettings(userId: string): FinanceSettingsRow | null {
  return readJson<FinanceSettingsRow | null>(`${FINANCE_SETTINGS_CACHE_PREFIX}${userId}`, null);
}

export function saveOfflineFinanceSettings(
  userId: string,
  settings: FinanceSettingsRow,
): void {
  writeJson(`${FINANCE_SETTINGS_CACHE_PREFIX}${userId}`, settings);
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
  const wasCreatedOffline = queue.some((op) => op.type === "createFocusSession" && op.localId === sessionId);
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

export function createFinanceTransactionOffline(
  userId: string,
  input: {
    amount: number;
    type: FinanceTransactionType;
    category: string;
    description: string;
    transaction_date: string;
  },
): FinanceTransactionRow {
  const localId = uid();
  const createdAt = new Date().toISOString();
  const tx: FinanceTransactionRow = {
    id: localId,
    user_id: userId,
    amount: input.amount,
    type: input.type,
    category: input.category,
    description: input.description,
    transaction_date: input.transaction_date,
    created_at: createdAt,
  };

  const transactions = [tx, ...readOfflineFinanceTransactions(userId)];
  saveOfflineFinanceTransactions(userId, transactions);

  const queue = readOfflineQueue(userId);
  queue.push({
    id: uid(),
    type: "createFinanceTx",
    localId,
    amount: input.amount,
    txType: input.type,
    category: input.category,
    description: input.description,
    transaction_date: input.transaction_date,
    created_at: createdAt,
    user_id: userId,
  });
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
  return tx;
}

export function deleteFinanceTransactionOffline(userId: string, txId: string): void {
  const transactions = readOfflineFinanceTransactions(userId).filter((t) => t.id !== txId);
  saveOfflineFinanceTransactions(userId, transactions);

  let queue = readOfflineQueue(userId);
  const wasCreatedOffline = queue.some((op) => op.type === "createFinanceTx" && op.localId === txId);
  queue = queue.filter((op) => {
    if (op.type === "createFinanceTx") return op.localId !== txId;
    if (op.type === "deleteFinanceTx") return op.txId !== txId;
    return true;
  });

  if (!wasCreatedOffline) {
    queue.push({ id: uid(), type: "deleteFinanceTx", txId });
  }
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
}

export function upsertFinanceSettingsOffline(
  userId: string,
  values: {
    daily_budget: number;
    monthly_savings_goal: number;
    currency_symbol: string;
  },
): FinanceSettingsRow {
  const updatedAt = new Date().toISOString();
  const existing = readOfflineFinanceSettings(userId);
  const next: FinanceSettingsRow = {
    id: existing?.id ?? uid(),
    user_id: userId,
    daily_budget: values.daily_budget,
    monthly_savings_goal: values.monthly_savings_goal,
    currency_symbol: values.currency_symbol,
    updated_at: updatedAt,
  };
  saveOfflineFinanceSettings(userId, next);

  const queue = readOfflineQueue(userId).filter((op) => op.type !== "upsertFinanceSettings");
  queue.push({
    id: uid(),
    type: "upsertFinanceSettings",
    daily_budget: values.daily_budget,
    monthly_savings_goal: values.monthly_savings_goal,
    currency_symbol: values.currency_symbol,
    updated_at: updatedAt,
    user_id: userId,
  });
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
  return next;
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
  const sessions = readOfflineFocusSessions(userId).map((s) => (s.id === oldId ? { ...s, id: newId } : s));
  saveOfflineFocusSessions(userId, sessions);

  const queue = readOfflineQueue(userId).map((op) => {
    if (op.type === "deleteFocusSession" && op.sessionId === oldId) {
      return { ...op, sessionId: newId };
    }
    return op;
  });
  saveOfflineQueue(userId, queue);
}

function replaceFinanceTxIdInQueueAndCache(userId: string, oldId: string, newId: string): void {
  const transactions = readOfflineFinanceTransactions(userId).map((t) =>
    t.id === oldId ? { ...t, id: newId } : t,
  );
  saveOfflineFinanceTransactions(userId, transactions);

  const queue = readOfflineQueue(userId).map((op) => {
    if (op.type === "deleteFinanceTx" && op.txId === oldId) {
      return { ...op, txId: newId };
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
        } else if (op.type === "createFinanceTx") {
          const { data, error } = await supabase
            .from("finance_transactions")
            .insert({
              amount: op.amount,
              type: op.txType,
              category: op.category,
              description: op.description,
              transaction_date: op.transaction_date,
              created_at: op.created_at,
            })
            .select("id")
            .single();
          if (error) throw error;
          if (data?.id && data.id !== op.localId) {
            replaceFinanceTxIdInQueueAndCache(userId, op.localId, data.id);
          }
        } else if (op.type === "deleteFinanceTx") {
          const { error } = await supabase
            .from("finance_transactions")
            .delete()
            .eq("id", op.txId);
          if (error) throw error;
        } else if (op.type === "upsertFinanceSettings") {
          const { error } = await supabase.from("finance_settings").upsert(
            {
              user_id: op.user_id,
              daily_budget: op.daily_budget,
              monthly_savings_goal: op.monthly_savings_goal,
              currency_symbol: op.currency_symbol,
              updated_at: op.updated_at,
            },
            { onConflict: "user_id" },
          );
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
          queryClient.invalidateQueries({ queryKey: ["finance-transactions"] }),
          queryClient.invalidateQueries({ queryKey: ["finance-settings"] }),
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