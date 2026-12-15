import { describe, expect, it } from "vitest";
import { summarizeFocusSessions } from "./focus-breakdown";
import type { FocusSessionRow } from "./focus-api";
import type { HabitWithChecks } from "./habits-api";

const makeHabit = (id: string, name: string, icon: string): HabitWithChecks => ({
  id,
  user_id: "user-1",
  name,
  identity_label: name,
  counterpart_label: "Otro",
  goal_days: 30,
  icon,
  consequences: null,
  start_date: "2026-12-01",
  created_at: "2026-12-01T10:00:00.000Z",
  habit_checks: [],
});

const makeSession = (
  id: string,
  habitId: string | null,
  durationSeconds: number,
  label: string | null = null,
): FocusSessionRow => ({
  id,
  user_id: "user-1",
  habit_id: habitId,
  duration_seconds: durationSeconds,
  mode: "timer",
  label,
  completed_at: "2026-12-12T12:00:00.000Z",
});

describe("summarizeFocusSessions", () => {
  it("acumula en una sola entrada todas las sesiones del mismo hábito dentro del periodo", () => {
    const habitsById = new Map<string, HabitWithChecks>([
      ["h-read", makeHabit("h-read", "Leer 20 min", "book")],
      ["h-code", makeHabit("h-code", "Programar", "code")],
    ]);

    const summary = summarizeFocusSessions(
      [
        makeSession("s1", "h-read", 25 * 60),
        makeSession("s2", "h-code", 40 * 60),
        makeSession("s3", "h-read", 35 * 60),
        makeSession("s4", null, 15 * 60, "Lectura libre"),
        makeSession("s5", null, 10 * 60, "lectura libre"),
      ],
      habitsById,
    );

    expect(summary.totalSeconds).toBe(125 * 60);
    expect(summary.totalSessions).toBe(5);
    expect(summary.entries).toEqual([
      {
        key: "habit:h-read",
        habitId: "h-read",
        title: "Leer 20 min",
        icon: "book",
        totalSeconds: 60 * 60,
        sessionCount: 2,
      },
      {
        key: "habit:h-code",
        habitId: "h-code",
        title: "Programar",
        icon: "code",
        totalSeconds: 40 * 60,
        sessionCount: 1,
      },
      {
        key: "free:lectura libre",
        habitId: null,
        title: "Lectura libre",
        icon: null,
        totalSeconds: 25 * 60,
        sessionCount: 2,
      },
    ]);
  });
});
