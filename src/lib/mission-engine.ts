import { addDays, formatISODate, localToday, parseISODate, type ISODate } from "./habit-engine";
import type {
  MissionCompletionRow,
  MissionObjectiveRow,
  MissionRow,
} from "./offline-sync";

export type EisenhowerQuadrant = "q1" | "q2" | "q3" | "q4";
export type ScheduleType = "single" | "range" | "custom" | "repeat";
export type RepeatRule = "none" | "daily" | "weekdays" | "weekly" | "monthly";
export type CalendarViewMode = "month" | "week" | "three_days";

export const SPONTANEOUS_MISSION_TITLE = "Espontáneas";

export const EISENHOWER_ORDER: readonly EisenhowerQuadrant[] = ["q1", "q2", "q3", "q4"];

export const EISENHOWER_META: Record<
  EisenhowerQuadrant,
  {
    code: string;
    label: string;
    shortLabel: string;
    actionHint: string;
    badgeClass: string;
    dotClass: string;
    borderClass: string;
  }
> = {
  q1: {
    code: "Q1",
    label: "Urgente e importante",
    shortLabel: "Q1 · Urgente e imp.",
    actionHint: "Hazlo primero",
    badgeClass: "border-regress/50 bg-regress/15 text-regress",
    dotClass: "bg-regress",
    borderClass: "border-regress/40",
  },
  q2: {
    code: "Q2",
    label: "Importante (No urgente)",
    shortLabel: "Q2 · Importante",
    actionHint: "Planifica y construye impacto",
    badgeClass: "border-progress/50 bg-progress/15 text-progress",
    dotClass: "bg-progress",
    borderClass: "border-progress/40",
  },
  q3: {
    code: "Q3",
    label: "Urgente (No importante)",
    shortLabel: "Q3 · Urgente",
    actionHint: "Resuelve rápido o delega",
    badgeClass: "border-midpoint/50 bg-midpoint/15 text-midpoint",
    dotClass: "bg-midpoint",
    borderClass: "border-midpoint/40",
  },
  q4: {
    code: "Q4",
    label: "Ni urgente ni importante",
    shortLabel: "Q4 · Opcional",
    actionHint: "Opcional o para tiempo libre",
    badgeClass: "border-border bg-muted/60 text-muted-foreground",
    dotClass: "bg-muted-foreground",
    borderClass: "border-border/70",
  },
};

export const EISENHOWER_RANK: Record<EisenhowerQuadrant, number> = {
  q1: 0,
  q2: 1,
  q3: 2,
  q4: 3,
};

export const REPEAT_LABELS: Record<RepeatRule, string> = {
  none: "Una sola vez",
  daily: "Todos los días",
  weekdays: "Lunes a viernes",
  weekly: "Cada semana",
  monthly: "Cada mes",
};

export const REMINDER_OFFSET_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "A la hora exacta" },
  { value: 10, label: "10 min antes" },
  { value: 30, label: "30 min antes" },
  { value: 60, label: "1 hora antes" },
];

export const OBJECTIVE_COLORS: readonly string[] = [
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
];

export function normalizeQuadrant(value: string): EisenhowerQuadrant {
  if (value === "q1" || value === "q2" || value === "q3" || value === "q4") return value;
  return "q1";
}

export function normalizeRepeatRule(value: string): RepeatRule {
  if (
    value === "none" ||
    value === "daily" ||
    value === "weekdays" ||
    value === "weekly" ||
    value === "monthly"
  ) {
    return value;
  }
  return "none";
}

export function normalizeCustomDates(raw: unknown): ISODate[] {
  if (!Array.isArray(raw)) return [];
  const valid = raw.filter(
    (item): item is ISODate => typeof item === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item),
  );
  return Array.from(new Set(valid)).sort();
}

export function normalizeScheduleType(
  mission: Pick<MissionRow, "schedule_type" | "repeat_rule" | "end_date" | "custom_dates">,
): ScheduleType {
  if (
    mission.schedule_type === "single" ||
    mission.schedule_type === "range" ||
    mission.schedule_type === "custom" ||
    mission.schedule_type === "repeat"
  ) {
    return mission.schedule_type;
  }
  if (normalizeRepeatRule(mission.repeat_rule) !== "none") return "repeat";
  if (normalizeCustomDates(mission.custom_dates).length > 0) return "custom";
  if (mission.end_date && mission.end_date > mission.due_date) return "range";
  return "single";
}

export function isSpontaneousObjective(
  obj: Pick<MissionObjectiveRow, "title" | "icon">,
): boolean {
  return obj.icon === "sparkles" || obj.title.trim().toLowerCase() === "espontáneas";
}

export interface MissionOccurrence {
  mission: MissionRow;
  objective: MissionObjectiveRow | null;
  date: ISODate;
  completed: boolean;
  isRepeating: boolean;
  scheduleType: ScheduleType;
  quadrant: EisenhowerQuadrant;
  priorityRank: number;
}

export interface MissionProgress {
  scheduleType: ScheduleType;
  plannedDates: ISODate[] | null;
  totalDays: number | null;
  completedDays: number;
  percent: number;
  isFullyCompleted: boolean;
}

export interface ScheduledMissionReminder {
  id: string;
  missionId: string;
  occurrenceDate: ISODate;
  triggerAtMs: number;
  title: string;
  body: string;
}

export function completionKey(missionId: string, date: ISODate): string {
  return `${missionId}:${date}`;
}

export function sortObjectivesByImportance(
  objectives: MissionObjectiveRow[],
): MissionObjectiveRow[] {
  return [...objectives].sort((a, b) => {
    const aSpont = isSpontaneousObjective(a);
    const bSpont = isSpontaneousObjective(b);
    if (aSpont !== bSpont) return aSpont ? -1 : 1;
    return a.created_at.localeCompare(b.created_at);
  });
}

function matchesRepeatRuleOnDate(mission: MissionRow, targetDate: ISODate): boolean {
  if (targetDate < mission.due_date) return false;
  if (mission.repeat_end_date && targetDate > mission.repeat_end_date) return false;
  const rule = normalizeRepeatRule(mission.repeat_rule);
  if (rule === "none") return targetDate === mission.due_date;
  if (rule === "daily") return true;

  const targetMs = parseISODate(targetDate);
  const startMs = parseISODate(mission.due_date);

  if (rule === "weekdays") {
    const day = new Date(targetMs).getUTCDay();
    return day >= 1 && day <= 5;
  }
  if (rule === "weekly") {
    return new Date(targetMs).getUTCDay() === new Date(startMs).getUTCDay();
  }
  if (rule === "monthly") {
    const startDay = Number(mission.due_date.slice(8, 10));
    const targetDay = Number(targetDate.slice(8, 10));
    if (targetDay === startDay) return true;
    const [ty = 2026, tm = 1] = targetDate.split("-").map(Number);
    const lastDayOfTargetMonth = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
    return startDay > lastDayOfTargetMonth && targetDay === lastDayOfTargetMonth;
  }
  return false;
}

export function missionOccursOnDate(mission: MissionRow, targetDate: ISODate): boolean {
  const scheduleType = normalizeScheduleType(mission);

  if (scheduleType === "single") {
    return targetDate === mission.due_date;
  }

  if (scheduleType === "range") {
    const end =
      mission.end_date && mission.end_date >= mission.due_date
        ? mission.end_date
        : mission.due_date;
    return targetDate >= mission.due_date && targetDate <= end;
  }

  if (scheduleType === "custom") {
    const dates = normalizeCustomDates(mission.custom_dates);
    if (dates.length === 0) return targetDate === mission.due_date;
    return dates.includes(targetDate);
  }

  return matchesRepeatRuleOnDate(mission, targetDate);
}

export function getMissionPlannedDates(mission: MissionRow): ISODate[] | null {
  const scheduleType = normalizeScheduleType(mission);

  if (scheduleType === "single") {
    return [mission.due_date];
  }

  if (scheduleType === "range") {
    const end =
      mission.end_date && mission.end_date >= mission.due_date
        ? mission.end_date
        : mission.due_date;
    const dates: ISODate[] = [];
    let cursor = mission.due_date;
    while (cursor <= end && dates.length < 366) {
      dates.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return dates;
  }

  if (scheduleType === "custom") {
    const dates = normalizeCustomDates(mission.custom_dates);
    return dates.length > 0 ? dates : [mission.due_date];
  }

  if (!mission.repeat_end_date || mission.repeat_end_date < mission.due_date) {
    return null;
  }

  const dates: ISODate[] = [];
  let cursor = mission.due_date;
  let guard = 0;
  while (cursor <= mission.repeat_end_date && guard < 366 && dates.length < 366) {
    if (matchesRepeatRuleOnDate(mission, cursor)) {
      dates.push(cursor);
    }
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return dates;
}

export function isMissionCompletedOnDate(
  mission: MissionRow,
  targetDate: ISODate,
  completedKeys: Set<string>,
): boolean {
  const scheduleType = normalizeScheduleType(mission);
  if (scheduleType === "single") {
    return mission.is_completed;
  }
  return completedKeys.has(completionKey(mission.id, targetDate));
}

export function getMissionProgress(
  mission: MissionRow,
  completedKeys: Set<string>,
): MissionProgress {
  const scheduleType = normalizeScheduleType(mission);
  const plannedDates = getMissionPlannedDates(mission);

  if (scheduleType === "single") {
    const done = mission.is_completed;
    return {
      scheduleType,
      plannedDates: [mission.due_date],
      totalDays: 1,
      completedDays: done ? 1 : 0,
      percent: done ? 100 : 0,
      isFullyCompleted: done,
    };
  }

  if (plannedDates) {
    const totalDays = plannedDates.length;
    const completedDays = plannedDates.filter((d) =>
      completedKeys.has(completionKey(mission.id, d)),
    ).length;
    const percent = totalDays > 0 ? Math.round((completedDays / totalDays) * 100) : 0;
    return {
      scheduleType,
      plannedDates,
      totalDays,
      completedDays,
      percent,
      isFullyCompleted: totalDays > 0 && completedDays >= totalDays,
    };
  }

  let completedDays = 0;
  const prefix = `${mission.id}:`;
  for (const key of completedKeys) {
    if (key.startsWith(prefix)) completedDays += 1;
  }
  return {
    scheduleType,
    plannedDates: null,
    totalDays: null,
    completedDays,
    percent: 0,
    isFullyCompleted: false,
  };
}

export function pickNextActionDateForMission(
  mission: MissionRow,
  today: ISODate,
  completedKeys: Set<string>,
): ISODate {
  const scheduleType = normalizeScheduleType(mission);
  if (scheduleType === "single" || scheduleType === "repeat") {
    return today;
  }
  if (missionOccursOnDate(mission, today)) {
    return today;
  }
  const planned = getMissionPlannedDates(mission) ?? [mission.due_date];
  const firstPending = planned.find((d) => !completedKeys.has(completionKey(mission.id, d)));
  return firstPending ?? planned[planned.length - 1] ?? mission.due_date;
}

export function sortOccurrencesByImportance(items: MissionOccurrence[]): MissionOccurrence[] {
  return [...items].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
    const timeA = a.mission.due_time ?? "99:99";
    const timeB = b.mission.due_time ?? "99:99";
    if (timeA !== timeB) return timeA.localeCompare(timeB);
    return a.mission.created_at.localeCompare(b.mission.created_at);
  });
}

export function expandMissionsInRange(input: {
  objectives: MissionObjectiveRow[];
  missions: MissionRow[];
  completions: MissionCompletionRow[];
  startDate: ISODate;
  endDate: ISODate;
  quadrantFilter: EisenhowerQuadrant | "all";
  objectiveFilter: string | "all";
}): Map<ISODate, MissionOccurrence[]> {
  const objectivesMap = new Map(input.objectives.map((o) => [o.id, o] as const));
  const completedKeys = new Set(
    input.completions.map((c) => completionKey(c.mission_id, c.occurrence_date)),
  );

  const byDate = new Map<ISODate, MissionOccurrence[]>();
  let cursor = input.startDate;
  while (cursor <= input.endDate) {
    byDate.set(cursor, []);
    cursor = addDays(cursor, 1);
  }

  for (const mission of input.missions) {
    const objective = objectivesMap.get(mission.objective_id) ?? null;
    const quadrant = normalizeQuadrant(mission.quadrant);

    if (input.objectiveFilter !== "all" && mission.objective_id !== input.objectiveFilter) {
      continue;
    }
    if (input.quadrantFilter !== "all" && quadrant !== input.quadrantFilter) {
      continue;
    }

    const priorityRank = EISENHOWER_RANK[quadrant];
    const scheduleType = normalizeScheduleType(mission);
    const isRepeating = scheduleType === "repeat";

    cursor = input.startDate;
    while (cursor <= input.endDate) {
      if (missionOccursOnDate(mission, cursor)) {
        const list = byDate.get(cursor);
        if (list) {
          list.push({
            mission,
            objective,
            date: cursor,
            completed: isMissionCompletedOnDate(mission, cursor, completedKeys),
            isRepeating,
            scheduleType,
            quadrant,
            priorityRank,
          });
        }
      }
      cursor = addDays(cursor, 1);
    }
  }

  for (const [date, items] of byDate.entries()) {
    byDate.set(date, sortOccurrencesByImportance(items));
  }

  return byDate;
}

export function parseTimeToMinutes(dueTime: string | null): number | null {
  if (!dueTime) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(dueTime.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function getMonthGridDates(anchorDate: ISODate): {
  dates: ISODate[];
  monthStart: ISODate;
  monthEnd: ISODate;
  monthIndex: number;
  year: number;
} {
  const [y = 2026, m = 1] = anchorDate.split("-").map(Number);
  const firstMs = Date.UTC(y, m - 1, 1);
  const lastMs = Date.UTC(y, m, 0);
  const monthStart = formatISODate(firstMs);
  const monthEnd = formatISODate(lastMs);
  const firstDayOfWeek = (new Date(firstMs).getUTCDay() + 6) % 7;
  const lastDayOfWeek = (new Date(lastMs).getUTCDay() + 6) % 7;
  const gridStart = addDays(monthStart, -firstDayOfWeek);
  const gridEnd = addDays(monthEnd, 6 - lastDayOfWeek);

  const dates: ISODate[] = [];
  let cursor = gridStart;
  while (cursor <= gridEnd) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return { dates, monthStart, monthEnd, monthIndex: m - 1, year: y };
}

export function getWeekDates(anchorDate: ISODate): ISODate[] {
  const dayOfWeek = (new Date(parseISODate(anchorDate)).getUTCDay() + 6) % 7;
  const monday = addDays(anchorDate, -dayOfWeek);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function getThreeDayDates(anchorDate: ISODate): ISODate[] {
  return [anchorDate, addDays(anchorDate, 1), addDays(anchorDate, 2)];
}

export function addMonths(iso: ISODate, delta: number): ISODate {
  const [y = 2026, m = 1, d = 1] = iso.split("-").map(Number);
  const targetMonthFirst = new Date(Date.UTC(y, m - 1 + delta, 1));
  const maxDay = new Date(
    Date.UTC(targetMonthFirst.getUTCFullYear(), targetMonthFirst.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const clampedDay = Math.min(d, maxDay);
  return formatISODate(
    Date.UTC(targetMonthFirst.getUTCFullYear(), targetMonthFirst.getUTCMonth(), clampedDay),
  );
}

export function computeReminderTriggerMs(
  date: ISODate,
  dueTime: string | null,
  offsetMinutes: number,
): number | null {
  const totalMinutes = parseTimeToMinutes(dueTime);
  if (totalMinutes === null) return null;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const [y = 2026, m = 1, d = 1] = date.split("-").map(Number);
  const target = new Date(y, m - 1, d, hours, minutes, 0, 0);
  return target.getTime() - Math.max(0, offsetMinutes) * 60_000;
}

export function buildUpcomingReminders(
  missions: MissionRow[],
  objectives: MissionObjectiveRow[],
  completions: MissionCompletionRow[],
  nowMs: number = Date.now(),
): ScheduledMissionReminder[] {
  const today = localToday(new Date(nowMs));
  const horizonEnd = addDays(today, 14);
  const objectivesMap = new Map(objectives.map((o) => [o.id, o] as const));
  const completedKeys = new Set(
    completions.map((c) => completionKey(c.mission_id, c.occurrence_date)),
  );

  const upcoming: ScheduledMissionReminder[] = [];

  for (const mission of missions) {
    if (!mission.reminder_enabled || !mission.due_time) continue;
    const obj = objectivesMap.get(mission.objective_id);
    const quadrant = normalizeQuadrant(mission.quadrant);
    const qLabel = EISENHOWER_META[quadrant].code;
    const objLabel = obj ? `${qLabel} · ${obj.title}` : qLabel;

    let cursor = today;
    while (cursor <= horizonEnd) {
      if (missionOccursOnDate(mission, cursor)) {
        const done = isMissionCompletedOnDate(mission, cursor, completedKeys);
        if (!done) {
          const triggerAtMs = computeReminderTriggerMs(
            cursor,
            mission.due_time,
            mission.reminder_offset_minutes,
          );
          if (triggerAtMs !== null && triggerAtMs > nowMs + 1000) {
            const offsetNote =
              mission.reminder_offset_minutes > 0 ? ` (${mission.due_time})` : "";
            upcoming.push({
              id: `${mission.id}:${cursor}`,
              missionId: mission.id,
              occurrenceDate: cursor,
              triggerAtMs,
              title: `${mission.title}${offsetNote}`,
              body: objLabel,
            });
          }
        }
      }
      cursor = addDays(cursor, 1);
    }
  }

  return upcoming.sort((a, b) => a.triggerAtMs - b.triggerAtMs).slice(0, 32);
}