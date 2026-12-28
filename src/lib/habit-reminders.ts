import { Capacitor } from "@capacitor/core";
import {
  requestNativeNotificationPermission,
  syncNativeFocusAlarmState,
  syncNativeHabitNotifications,
  type NativeHabitReminderEntry,
  type NativeHabitStateEntry,
} from "./focus-alerts";
import { computeHabitState, getHabitRiskInfo } from "./habit-engine";
import type { HabitWithChecks } from "./habits-api";

export interface HabitReminderSetting {
  enabled: boolean;
  time: string; // "HH:MM"
}

export interface HabitReminderPreferences {
  nightlyEnabled: boolean;
  nightlyTime: string; // "HH:MM"
  dangerEnabled: boolean;
  dangerTime: string; // "HH:MM"
  dangerMinDays: number; // 2..7
}

export const DEFAULT_REMINDER_TIME = "09:00";
export const DEFAULT_NIGHTLY_TIME = "22:00";
export const DEFAULT_DANGER_TIME = "19:00";
export const DEFAULT_DANGER_MIN_DAYS = 2;

export const DEFAULT_REMINDER_PREFERENCES: HabitReminderPreferences = {
  nightlyEnabled: true,
  nightlyTime: DEFAULT_NIGHTLY_TIME,
  dangerEnabled: true,
  dangerTime: DEFAULT_DANGER_TIME,
  dangerMinDays: DEFAULT_DANGER_MIN_DAYS,
};

const STORAGE_PREFIX = "balance:habit-reminders:";
const PREFS_STORAGE_PREFIX = "balance:habit-reminder-prefs:";
export const HABIT_REMINDERS_CHANGED_EVENT = "balance:habit-reminders-changed";

export type HabitReminderMap = Record<string, HabitReminderSetting>;

export function parseReminderTime(time: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  return { hour, minute };
}

function formatTimeOrFallback(time: string | undefined, fallback: string): string {
  const parsed = time ? parseReminderTime(time) : null;
  if (!parsed) return fallback;
  return `${String(parsed.hour).padStart(2, "0")}:${String(parsed.minute).padStart(2, "0")}`;
}

export function normalizeReminderSetting(
  input?: Partial<HabitReminderSetting> | null,
): HabitReminderSetting {
  return {
    enabled: Boolean(input?.enabled),
    time: formatTimeOrFallback(input?.time, DEFAULT_REMINDER_TIME),
  };
}

export function normalizeReminderPreferences(
  input?: Partial<HabitReminderPreferences> | null,
): HabitReminderPreferences {
  const rawDays = Number(input?.dangerMinDays);
  const dangerMinDays = Number.isFinite(rawDays)
    ? Math.max(2, Math.min(7, Math.floor(rawDays)))
    : DEFAULT_DANGER_MIN_DAYS;

  return {
    nightlyEnabled: input?.nightlyEnabled ?? DEFAULT_REMINDER_PREFERENCES.nightlyEnabled,
    nightlyTime: formatTimeOrFallback(input?.nightlyTime, DEFAULT_NIGHTLY_TIME),
    dangerEnabled: input?.dangerEnabled ?? DEFAULT_REMINDER_PREFERENCES.dangerEnabled,
    dangerTime: formatTimeOrFallback(input?.dangerTime, DEFAULT_DANGER_TIME),
    dangerMinDays,
  };
}

export function readHabitReminderPreferences(userId: string): HabitReminderPreferences {
  if (typeof window === "undefined" || !userId) return { ...DEFAULT_REMINDER_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(`${PREFS_STORAGE_PREFIX}${userId}`);
    if (!raw) return { ...DEFAULT_REMINDER_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<HabitReminderPreferences>;
    return normalizeReminderPreferences(parsed);
  } catch {
    return { ...DEFAULT_REMINDER_PREFERENCES };
  }
}

export function saveHabitReminderPreferences(
  userId: string,
  prefs: Partial<HabitReminderPreferences>,
): HabitReminderPreferences {
  const current = readHabitReminderPreferences(userId);
  const next = normalizeReminderPreferences({ ...current, ...prefs });
  if (typeof window === "undefined" || !userId) return next;
  try {
    window.localStorage.setItem(`${PREFS_STORAGE_PREFIX}${userId}`, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(HABIT_REMINDERS_CHANGED_EVENT));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function readAllHabitReminders(userId: string): HabitReminderMap {
  if (typeof window === "undefined" || !userId) return {};
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<HabitReminderSetting>>;
    const out: HabitReminderMap = {};
    for (const [habitId, value] of Object.entries(parsed)) {
      if (habitId) {
        out[habitId] = normalizeReminderSetting(value);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function readHabitReminder(userId: string, habitId: string): HabitReminderSetting {
  const map = readAllHabitReminders(userId);
  return map[habitId] ?? { enabled: false, time: DEFAULT_REMINDER_TIME };
}

export function saveHabitReminder(
  userId: string,
  habitId: string,
  setting: HabitReminderSetting,
): void {
  if (typeof window === "undefined" || !userId || !habitId) return;
  const map = readAllHabitReminders(userId);
  const normalized = normalizeReminderSetting(setting);
  if (!normalized.enabled && normalized.time === DEFAULT_REMINDER_TIME) {
    delete map[habitId];
  } else {
    map[habitId] = normalized;
  }
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(HABIT_REMINDERS_CHANGED_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function buildNativeHabitReminders(
  habits: HabitWithChecks[],
  remindersMap: HabitReminderMap,
): NativeHabitReminderEntry[] {
  const entries: NativeHabitReminderEntry[] = [];
  for (const habit of habits) {
    const config = remindersMap[habit.id];
    if (!config?.enabled) continue;
    const parsed = parseReminderTime(config.time);
    if (!parsed) continue;
    entries.push({
      habitId: habit.id,
      name: habit.name,
      identityLabel: habit.identity_label,
      hour: parsed.hour,
      minute: parsed.minute,
    });
  }
  return entries;
}

export function buildNativeHabitStates(
  habits: HabitWithChecks[],
  today: string,
): NativeHabitStateEntry[] {
  return habits.map((habit) => {
    const state = computeHabitState({
      startDate: habit.start_date,
      goalDays: habit.goal_days,
      checkDates: habit.habit_checks.map((c) => c.check_date),
      today,
    });
    const risk = getHabitRiskInfo(state);
    return {
      name: habit.name,
      checkedToday: state.checkedToday,
      missedStreak: risk.missedStreak,
    };
  });
}

export function countPendingHabitsForDate(habits: HabitWithChecks[], today: string): number {
  return habits.reduce((count, habit) => {
    const checkedToday = habit.habit_checks.some((check) => check.check_date === today);
    return checkedToday ? count : count + 1;
  }, 0);
}

export function formatNightlyPendingMessage(pendingCount: number): string {
  return `⚠️ Te quedan ${pendingCount} hábitos sin marcar. A medianoche retrocederán un día.`;
}

export function formatDangerRegressionMessage(params: {
  count: number;
  minDays: number;
  singleName?: string;
  singleDays?: number;
}): string {
  const { count, minDays, singleName, singleDays } = params;
  if (count === 1 && singleName?.trim()) {
    return `⚠️ ${singleName.trim()} lleva ${singleDays ?? minDays} días retrocediendo. Rescátalo hoy.`;
  }
  return `⚠️ Tienes ${count} hábitos retrocediendo ${minDays} o más días. Rescátalos hoy para frenar la caída.`;
}

export async function isNotificationPermissionGranted(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    const status = await syncNativeFocusAlarmState();
    return Boolean(status?.notificationsAllowed);
  }
  if (typeof window !== "undefined" && "Notification" in window) {
    return window.Notification.permission === "granted";
  }
  return false;
}

export async function requestFriendlyNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    return requestNativeNotificationPermission();
  }
  if (typeof window !== "undefined" && "Notification" in window) {
    if (window.Notification.permission === "granted") return true;
    try {
      const result = await window.Notification.requestPermission();
      return result === "granted";
    } catch {
      return false;
    }
  }
  return false;
}

export async function syncAllHabitNotifications(params: {
  userId: string;
  habits: HabitWithChecks[];
  today: string;
}): Promise<void> {
  const { userId, habits, today } = params;
  const remindersMap = readAllHabitReminders(userId);
  const prefs = readHabitReminderPreferences(userId);
  const nightly = parseReminderTime(prefs.nightlyTime) ?? { hour: 22, minute: 0 };
  const danger = parseReminderTime(prefs.dangerTime) ?? { hour: 19, minute: 0 };
  const reminders = buildNativeHabitReminders(habits, remindersMap);
  const habitStates = buildNativeHabitStates(habits, today);
  const pendingCount = countPendingHabitsForDate(habits, today);

  await syncNativeHabitNotifications({
    today,
    pendingCount,
    totalHabitsCount: habits.length,
    nightlyEnabled: prefs.nightlyEnabled,
    nightlyHour: nightly.hour,
    nightlyMinute: nightly.minute,
    dangerEnabled: prefs.dangerEnabled,
    dangerHour: danger.hour,
    dangerMinute: danger.minute,
    dangerMinDays: prefs.dangerMinDays,
    reminders,
    habitStates,
  });
}