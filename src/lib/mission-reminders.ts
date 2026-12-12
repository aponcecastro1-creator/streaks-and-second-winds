import { Capacitor, registerPlugin } from "@capacitor/core";
import { buildUpcomingReminders } from "./mission-engine";
import type {
  MissionCompletionRow,
  MissionObjectiveRow,
  MissionRow,
} from "./offline-sync";

export interface MissionReminderStatus {
  notificationsAllowed: boolean;
  exactAlarmAllowed: boolean;
}

interface MissionReminderNativePlugin {
  syncReminders(options: {
    reminders: {
      id: string;
      triggerAtMs: number;
      title: string;
      body: string;
    }[];
  }): Promise<{ scheduledCount: number; exact?: boolean }>;
  cancelAllReminders(): Promise<{ canceled: boolean }>;
  getReminderPermissionStatus(): Promise<MissionReminderStatus>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  openExactAlarmSettings(): Promise<{ opened: boolean }>;
}

const MissionReminder = registerPlugin<MissionReminderNativePlugin>("MissionReminder");

let webTimers: number[] = [];
const firedWebIds = new Set<string>();

function clearWebTimers(): void {
  for (const id of webTimers) {
    window.clearTimeout(id);
  }
  webTimers = [];
}

export async function syncNativeMissionReminders(
  missions: MissionRow[],
  objectives: MissionObjectiveRow[],
  completions: MissionCompletionRow[],
): Promise<void> {
  if (typeof window === "undefined") return;
  const reminders = buildUpcomingReminders(missions, objectives, completions);

  if (Capacitor.isNativePlatform()) {
    try {
      await MissionReminder.syncReminders({
        reminders: reminders.map((r) => ({
          id: r.id,
          triggerAtMs: r.triggerAtMs,
          title: r.title,
          body: r.body,
        })),
      });
    } catch {
      // Ignore native bridge error on unsupported devices
    }
    return;
  }

  clearWebTimers();
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }

  const now = Date.now();
  for (const r of reminders) {
    if (firedWebIds.has(r.id)) continue;
    const delay = r.triggerAtMs - now;
    if (delay <= 0 || delay > 12 * 3600_000) continue;
    const timeoutId = window.setTimeout(() => {
      if (firedWebIds.has(r.id)) return;
      firedWebIds.add(r.id);
      try {
        new Notification(r.title, { body: r.body });
      } catch {
        // Ignore Notification errors
      }
    }, delay);
    webTimers.push(timeoutId);
  }
}

export async function getNativeMissionReminderStatus(): Promise<MissionReminderStatus | null> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof window !== "undefined" && "Notification" in window) {
      return {
        notificationsAllowed: Notification.permission === "granted",
        exactAlarmAllowed: true,
      };
    }
    return null;
  }
  try {
    return await MissionReminder.getReminderPermissionStatus();
  } catch {
    return null;
  }
}

export async function requestMissionNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await MissionReminder.requestNotificationPermission();
      return Boolean(res.granted);
    } catch {
      return false;
    }
  }
  if (typeof window !== "undefined" && "Notification" in window) {
    try {
      const perm = await Notification.requestPermission();
      return perm === "granted";
    } catch {
      return false;
    }
  }
  return false;
}

export async function openMissionExactAlarmSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await MissionReminder.openExactAlarmSettings();
  } catch {
    // Ignore
  }
}