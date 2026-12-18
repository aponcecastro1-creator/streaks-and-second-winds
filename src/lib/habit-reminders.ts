import { Capacitor } from "@capacitor/core";
import {
  requestNativeNotificationPermission,
  syncNativeFocusAlarmState,
  syncNativeHabitNotifications,
  type NativeHabitReminderEntry,
} from "./focus-alerts";
import type { HabitWithChecks } from "./habits-api";

export interface HabitReminderSetting {
  enabled: boolean;
  time: string; // "HH:MM"
}

export const DEFAULT_REMINDER_TIME = "09:00";
const STORAGE_PREFIX = "balance:habit-reminders:";
export const HABIT_REMINDERS_CHANGED_EVENT = "balance:habit-reminders-changed";

export type HabitReminderMap = Record<string, HabitReminderSetting>;

export function parseReminderTime(time: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  return { hour, minute };
}

export function normalizeReminderSetting(input?: Partial<HabitReminderSetting> | null): HabitReminderSetting {
  const parsed = input?.time ? parseReminderTime(input.time) : null;
  const formattedTime = parsed
    ? `${String(parsed.hour).padStart(2, "0")}:${String(parsed.minute).padStart(2, "0")}`
    : DEFAULT_REMINDER_TIME;
  return {
    enabled: Boolean(input?.enabled),
    time: formattedTime,
  };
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

export function countPendingHabitsForDate(habits: HabitWithChecks[], today: string): number {
  return habits.reduce((count, habit) => {
    const checkedToday = habit.habit_checks.some((check) => check.check_date === today);
    return checkedToday ? count : count + 1;
  }, 0);
}

export function formatNightlyPendingMessage(pendingCount: number): string {
  return `⚠️ Te quedan ${pendingCount} hábitos sin marcar. A medianoche retrocederán un día.`;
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
  const reminders = buildNativeHabitReminders(habits, remindersMap);
  const pendingCount = countPendingHabitsForDate(habits, today);

  await syncNativeHabitNotifications({
    today,
    pendingCount,
    totalHabitsCount: habits.length,
    reminders,
  });
}