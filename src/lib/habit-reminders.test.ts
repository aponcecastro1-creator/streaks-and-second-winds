import { describe, expect, it } from "vitest";
import type { HabitWithChecks } from "./habits-api";
import {
  buildNativeHabitReminders,
  countPendingHabitsForDate,
  formatNightlyPendingMessage,
  parseReminderTime,
} from "./habit-reminders";

const sampleHabit = (id: string, checkDates: string[]): HabitWithChecks => ({
  id,
  user_id: "u-1",
  name: `Hábito ${id}`,
  identity_label: "Constante",
  counterpart_label: "Inconstante",
  goal_days: 30,
  icon: "sparkles",
  consequences: null,
  start_date: "2026-12-01",
  created_at: "2026-12-01T10:00:00.000Z",
  habit_checks: checkDates.map((check_date) => ({ check_date })),
});

describe("habit reminders & nightly alert helpers", () => {
  it("parses valid HH:MM reminder times and rejects invalid values", () => {
    expect(parseReminderTime("08:30")).toEqual({ hour: 8, minute: 30 });
    expect(parseReminderTime("22:00")).toEqual({ hour: 22, minute: 0 });
    expect(parseReminderTime("25:00")).toBeNull();
    expect(parseReminderTime("invalid")).toBeNull();
  });

  it("builds native reminder payloads only for enabled habits", () => {
    const habits = [sampleHabit("h1", []), sampleHabit("h2", ["2026-12-17"])];
    const reminders = buildNativeHabitReminders(habits, {
      h1: { enabled: true, time: "07:45" },
      h2: { enabled: false, time: "21:00" },
    });

    expect(reminders).toEqual([
      {
        habitId: "h1",
        name: "Hábito h1",
        identityLabel: "Constante",
        hour: 7,
        minute: 45,
      },
    ]);
  });

  it("counts pending habits and builds the exact 10 PM warning copy", () => {
    const habits = [
      sampleHabit("h1", ["2026-12-17"]),
      sampleHabit("h2", []),
      sampleHabit("h3", []),
    ];
    const pending = countPendingHabitsForDate(habits, "2026-12-17");
    expect(pending).toBe(2);
    expect(formatNightlyPendingMessage(pending)).toBe(
      "⚠️ Te quedan 2 hábitos sin marcar. A medianoche retrocederán un día.",
    );

    const nonePending = countPendingHabitsForDate([sampleHabit("h1", ["2026-12-17"])], "2026-12-17");
    expect(nonePending).toBe(0);
  });
});