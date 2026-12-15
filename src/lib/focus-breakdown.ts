import type { FocusSessionRow } from "./focus-api";
import type { HabitWithChecks } from "./habits-api";

export interface FocusBreakdownEntry {
  key: string;
  habitId: string | null;
  title: string;
  icon: string | null;
  totalSeconds: number;
  sessionCount: number;
}

export interface FocusBreakdownSummary {
  entries: FocusBreakdownEntry[];
  totalSeconds: number;
  totalSessions: number;
}

export function summarizeFocusSessions(
  sessions: FocusSessionRow[],
  habitsById: Map<string, HabitWithChecks>,
): FocusBreakdownSummary {
  const grouped = new Map<string, FocusBreakdownEntry>();
  let totalSeconds = 0;

  for (const session of sessions) {
    const duration = Number.isFinite(session.duration_seconds)
      ? Math.max(0, Math.round(session.duration_seconds))
      : 0;
    if (duration <= 0) continue;

    totalSeconds += duration;

    const linkedHabit = session.habit_id ? habitsById.get(session.habit_id) : undefined;
    const cleanLabel = session.label?.trim() || "";
    const key = session.habit_id
      ? `habit:${session.habit_id}`
      : cleanLabel
        ? `free:${cleanLabel.toLowerCase()}`
        : "free:__default__";
    const title =
      linkedHabit?.name || cleanLabel || (session.habit_id ? "Hábito eliminado" : "Sesión libre");
    const icon = linkedHabit?.icon ?? null;

    const existing = grouped.get(key);
    if (existing) {
      existing.totalSeconds += duration;
      existing.sessionCount += 1;
      if (!existing.icon && icon) {
        existing.icon = icon;
      }
    } else {
      grouped.set(key, {
        key,
        habitId: session.habit_id,
        title,
        icon,
        totalSeconds: duration,
        sessionCount: 1,
      });
    }
  }

  const entries = Array.from(grouped.values()).sort((a, b) => {
    if (b.totalSeconds !== a.totalSeconds) return b.totalSeconds - a.totalSeconds;
    if (b.sessionCount !== a.sessionCount) return b.sessionCount - a.sessionCount;
    return a.title.localeCompare(b.title, "es");
  });

  return {
    entries,
    totalSeconds,
    totalSessions: entries.reduce((sum, item) => sum + item.sessionCount, 0),
  };
}
