import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { HabitFormValues, HabitWithChecks } from "./habits-api";

export type FocusMode = "timer" | "stopwatch";
export type FocusSessionRow = Database["public"]["Tables"]["focus_sessions"]["Row"];
export type MissionObjectiveRow = Database["public"]["Tables"]["mission_objectives"]["Row"];
export type MissionRow = Database["public"]["Tables"]["missions"]["Row"];
export type MissionCompletionRow = Database["public"]["Tables"]["mission_completions"]["Row"];

export interface ObjectiveOfflineInput {
  title: string;
  description: string | null;
  quadrant: string;
  color: string;
  icon: string;
}

export interface MissionOfflineInput {
  objective_id: string;
  title: string;
  description: string | null;
  quadrant: string;
  schedule_type: string;
  due_date: string;
  end_date: string | null;
  custom_dates: string[];
  due_time: string | null;
  repeat_rule: string;
  repeat_end_date: string | null;
  reminder_enabled: boolean;
  reminder_offset_minutes: number;
}

const CACHE_PREFIX = "balance:offline:habits:";
const FOCUS_CACHE_PREFIX = "balance:offline:focus:";
const OBJECTIVES_CACHE_PREFIX = "balance:offline:objectives:";
const MISSIONS_CACHE_PREFIX = "balance:offline:missions:";
const MISSION_COMPLETIONS_CACHE_PREFIX = "balance:offline:mission-completions:";
const QUEUE_PREFIX = "balance:offline:queue:";

const VALID_MUTATION_TYPES = new Set<string>([
  "createHabit",
  "updateHabit",
  "deleteHabit",
  "toggleCheck",
  "createFocusSession",
  "deleteFocusSession",
  "createObjective",
  "updateObjective",
  "deleteObjective",
  "createMission",
  "updateMission",
  "deleteMission",
  "toggleMissionSingle",
  "toggleMissionOccurrence",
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
    }
  | {
      id: string;
      type: "createObjective";
      localId: string;
      values: ObjectiveOfflineInput;
      created_at: string;
      user_id: string;
    }
  | {
      id: string;
      type: "updateObjective";
      objectiveId: string;
      values: ObjectiveOfflineInput;
    }
  | {
      id: string;
      type: "deleteObjective";
      objectiveId: string;
    }
  | {
      id: string;
      type: "createMission";
      localId: string;
      values: MissionOfflineInput;
      created_at: string;
      user_id: string;
    }
  | {
      id: string;
      type: "updateMission";
      missionId: string;
      values: MissionOfflineInput;
    }
  | {
      id: string;
      type: "deleteMission";
      missionId: string;
    }
  | {
      id: string;
      type: "toggleMissionSingle";
      missionId: string;
      nextCompleted: boolean;
      completedAt: string | null;
    }
  | {
      id: string;
      type: "toggleMissionOccurrence";
      missionId: string;
      occurrenceDate: string;
      nextCompleted: boolean;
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

function normalizeOfflineMission(m: MissionRow): MissionRow {
  const fallbackType = m.repeat_rule && m.repeat_rule !== "none" ? "repeat" : "single";
  const q =
    m.quadrant === "q1" || m.quadrant === "q2" || m.quadrant === "q3" || m.quadrant === "q4"
      ? m.quadrant
      : "q1";
  return {
    ...m,
    quadrant: q,
    schedule_type: m.schedule_type || fallbackType,
    end_date: m.end_date ?? null,
    custom_dates: Array.isArray(m.custom_dates) ? m.custom_dates : [],
  };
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

export function readOfflineObjectives(userId: string): MissionObjectiveRow[] {
  return readJson<MissionObjectiveRow[]>(`${OBJECTIVES_CACHE_PREFIX}${userId}`, []);
}

export function saveOfflineObjectives(userId: string, rows: MissionObjectiveRow[]): void {
  writeJson(`${OBJECTIVES_CACHE_PREFIX}${userId}`, rows);
}

export function readOfflineMissions(userId: string): MissionRow[] {
  return readJson<MissionRow[]>(`${MISSIONS_CACHE_PREFIX}${userId}`, []).map(normalizeOfflineMission);
}

export function saveOfflineMissions(userId: string, rows: MissionRow[]): void {
  writeJson(`${MISSIONS_CACHE_PREFIX}${userId}`, rows.map(normalizeOfflineMission));
}

export function readOfflineMissionCompletions(userId: string): MissionCompletionRow[] {
  return readJson<MissionCompletionRow[]>(`${MISSION_COMPLETIONS_CACHE_PREFIX}${userId}`, []);
}

export function saveOfflineMissionCompletions(userId: string, rows: MissionCompletionRow[]): void {
  writeJson(`${MISSION_COMPLETIONS_CACHE_PREFIX}${userId}`, rows);
}

export function readOfflineQueue(userId: string): OfflineMutation[] {
  const raw = readJson<OfflineMutation[]>(`${QUEUE_PREFIX}${userId}`, []);
  return raw.filter((op) => Boolean(op && typeof op.type === "string" && VALID_MUTATION_TYPES.has(op.type)));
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

export function createObjectiveOffline(
  userId: string,
  values: ObjectiveOfflineInput,
): MissionObjectiveRow {
  const localId = uid();
  const createdAt = new Date().toISOString();
  const row: MissionObjectiveRow = {
    id: localId,
    user_id: userId,
    title: values.title,
    description: values.description,
    quadrant: values.quadrant,
    color: values.color,
    icon: values.icon,
    created_at: createdAt,
  };
  saveOfflineObjectives(userId, [...readOfflineObjectives(userId), row]);
  const queue = readOfflineQueue(userId);
  queue.push({
    id: uid(),
    type: "createObjective",
    localId,
    values,
    created_at: createdAt,
    user_id: userId,
  });
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
  return row;
}

export function updateObjectiveOffline(
  userId: string,
  objectiveId: string,
  values: ObjectiveOfflineInput,
): void {
  const next = readOfflineObjectives(userId).map((o) =>
    o.id === objectiveId ? { ...o, ...values } : o,
  );
  saveOfflineObjectives(userId, next);
  const queue = readOfflineQueue(userId);
  const createIndex = queue.findIndex(
    (op) => op.type === "createObjective" && op.localId === objectiveId,
  );
  if (createIndex !== -1) {
    const existing = queue[createIndex];
    if (existing?.type === "createObjective") {
      queue[createIndex] = { ...existing, values };
    }
  } else {
    queue.push({ id: uid(), type: "updateObjective", objectiveId, values });
  }
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
}

export function deleteObjectiveOffline(userId: string, objectiveId: string): void {
  saveOfflineObjectives(
    userId,
    readOfflineObjectives(userId).filter((o) => o.id !== objectiveId),
  );
  const removedMissionIds = new Set(
    readOfflineMissions(userId)
      .filter((m) => m.objective_id === objectiveId)
      .map((m) => m.id),
  );
  saveOfflineMissions(
    userId,
    readOfflineMissions(userId).filter((m) => m.objective_id !== objectiveId),
  );
  saveOfflineMissionCompletions(
    userId,
    readOfflineMissionCompletions(userId).filter((c) => !removedMissionIds.has(c.mission_id)),
  );
  let queue = readOfflineQueue(userId);
  const wasCreatedOffline = queue.some(
    (op) => op.type === "createObjective" && op.localId === objectiveId,
  );
  queue = queue.filter((op) => {
    if (op.type === "createObjective") return op.localId !== objectiveId;
    if (op.type === "updateObjective" || op.type === "deleteObjective") {
      return op.objectiveId !== objectiveId;
    }
    if (op.type === "createMission" && op.values.objective_id === objectiveId) return false;
    if (
      (op.type === "updateMission" ||
        op.type === "deleteMission" ||
        op.type === "toggleMissionSingle" ||
        op.type === "toggleMissionOccurrence") &&
      removedMissionIds.has(op.missionId)
    ) {
      return false;
    }
    return true;
  });
  if (!wasCreatedOffline) {
    queue.push({ id: uid(), type: "deleteObjective", objectiveId });
  }
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
}

export function createMissionOffline(userId: string, values: MissionOfflineInput): MissionRow {
  const localId = uid();
  const createdAt = new Date().toISOString();
  const row: MissionRow = {
    id: localId,
    user_id: userId,
    objective_id: values.objective_id,
    title: values.title,
    description: values.description,
    quadrant: values.quadrant,
    schedule_type: values.schedule_type,
    due_date: values.due_date,
    end_date: values.end_date,
    custom_dates: values.custom_dates,
    due_time: values.due_time,
    repeat_rule: values.repeat_rule,
    repeat_end_date: values.repeat_end_date,
    reminder_enabled: values.reminder_enabled,
    reminder_offset_minutes: values.reminder_offset_minutes,
    is_completed: false,
    completed_at: null,
    created_at: createdAt,
  };
  saveOfflineMissions(userId, [...readOfflineMissions(userId), row]);
  const queue = readOfflineQueue(userId);
  queue.push({
    id: uid(),
    type: "createMission",
    localId,
    values,
    created_at: createdAt,
    user_id: userId,
  });
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
  return row;
}

export function updateMissionOffline(
  userId: string,
  missionId: string,
  values: MissionOfflineInput,
): void {
  saveOfflineMissions(
    userId,
    readOfflineMissions(userId).map((m) => (m.id === missionId ? { ...m, ...values } : m)),
  );
  const queue = readOfflineQueue(userId);
  const createIndex = queue.findIndex(
    (op) => op.type === "createMission" && op.localId === missionId,
  );
  if (createIndex !== -1) {
    const existing = queue[createIndex];
    if (existing?.type === "createMission") {
      queue[createIndex] = { ...existing, values };
    }
  } else {
    queue.push({ id: uid(), type: "updateMission", missionId, values });
  }
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
}

export function deleteMissionOffline(userId: string, missionId: string): void {
  saveOfflineMissions(
    userId,
    readOfflineMissions(userId).filter((m) => m.id !== missionId),
  );
  saveOfflineMissionCompletions(
    userId,
    readOfflineMissionCompletions(userId).filter((c) => c.mission_id !== missionId),
  );
  let queue = readOfflineQueue(userId);
  const wasCreatedOffline = queue.some(
    (op) => op.type === "createMission" && op.localId === missionId,
  );
  queue = queue.filter((op) => {
    if (op.type === "createMission") return op.localId !== missionId;
    if (
      op.type === "updateMission" ||
      op.type === "deleteMission" ||
      op.type === "toggleMissionSingle" ||
      op.type === "toggleMissionOccurrence"
    ) {
      return op.missionId !== missionId;
    }
    return true;
  });
  if (!wasCreatedOffline) {
    queue.push({ id: uid(), type: "deleteMission", missionId });
  }
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
}

export function toggleMissionSingleOffline(
  userId: string,
  missionId: string,
  nextCompleted: boolean,
  completedAt: string | null,
): void {
  saveOfflineMissions(
    userId,
    readOfflineMissions(userId).map((m) =>
      m.id === missionId ? { ...m, is_completed: nextCompleted, completed_at: completedAt } : m,
    ),
  );
  const queue = readOfflineQueue(userId).filter(
    (op) => !(op.type === "toggleMissionSingle" && op.missionId === missionId),
  );
  queue.push({ id: uid(), type: "toggleMissionSingle", missionId, nextCompleted, completedAt });
  saveOfflineQueue(userId, queue);
  notifyOfflineQueued();
}

export function toggleMissionOccurrenceOffline(
  userId: string,
  missionId: string,
  occurrenceDate: string,
  nextCompleted: boolean,
): void {
  const existing = readOfflineMissionCompletions(userId).filter(
    (c) => !(c.mission_id === missionId && c.occurrence_date === occurrenceDate),
  );
  if (nextCompleted) {
    existing.push({
      id: uid(),
      user_id: userId,
      mission_id: missionId,
      occurrence_date: occurrenceDate,
      completed_at: new Date().toISOString(),
    });
  }
  saveOfflineMissionCompletions(userId, existing);
  const queue = readOfflineQueue(userId).filter(
    (op) =>
      !(
        op.type === "toggleMissionOccurrence" &&
        op.missionId === missionId &&
        op.occurrenceDate === occurrenceDate
      ),
  );
  queue.push({
    id: uid(),
    type: "toggleMissionOccurrence",
    missionId,
    occurrenceDate,
    nextCompleted,
  });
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

function replaceObjectiveIdInQueueAndCache(userId: string, oldId: string, newId: string): void {
  saveOfflineObjectives(
    userId,
    readOfflineObjectives(userId).map((o) => (o.id === oldId ? { ...o, id: newId } : o)),
  );
  saveOfflineMissions(
    userId,
    readOfflineMissions(userId).map((m) =>
      m.objective_id === oldId ? { ...m, objective_id: newId } : m,
    ),
  );
  const queue = readOfflineQueue(userId).map((op) => {
    if (op.type === "updateObjective" || op.type === "deleteObjective") {
      return op.objectiveId === oldId ? { ...op, objectiveId: newId } : op;
    }
    if (op.type === "createMission" && op.values.objective_id === oldId) {
      return { ...op, values: { ...op.values, objective_id: newId } };
    }
    if (op.type === "updateMission" && op.values.objective_id === oldId) {
      return { ...op, values: { ...op.values, objective_id: newId } };
    }
    return op;
  });
  saveOfflineQueue(userId, queue);
}

function replaceMissionIdInQueueAndCache(userId: string, oldId: string, newId: string): void {
  saveOfflineMissions(
    userId,
    readOfflineMissions(userId).map((m) => (m.id === oldId ? { ...m, id: newId } : m)),
  );
  saveOfflineMissionCompletions(
    userId,
    readOfflineMissionCompletions(userId).map((c) =>
      c.mission_id === oldId ? { ...c, mission_id: newId } : c,
    ),
  );
  const queue = readOfflineQueue(userId).map((op) => {
    if (
      op.type === "updateMission" ||
      op.type === "deleteMission" ||
      op.type === "toggleMissionSingle" ||
      op.type === "toggleMissionOccurrence"
    ) {
      return op.missionId === oldId ? { ...op, missionId: newId } : op;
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
        } else if (op.type === "createObjective") {
          const { data, error } = await supabase
            .from("mission_objectives")
            .insert({ ...op.values, created_at: op.created_at })
            .select("id")
            .single();
          if (error) throw error;
          if (data?.id && data.id !== op.localId) {
            replaceObjectiveIdInQueueAndCache(userId, op.localId, data.id);
          }
        } else if (op.type === "updateObjective") {
          const { error } = await supabase
            .from("mission_objectives")
            .update(op.values)
            .eq("id", op.objectiveId);
          if (error) throw error;
        } else if (op.type === "deleteObjective") {
          const { error } = await supabase
            .from("mission_objectives")
            .delete()
            .eq("id", op.objectiveId);
          if (error) throw error;
        } else if (op.type === "createMission") {
          const { data, error } = await supabase
            .from("missions")
            .insert({ ...op.values, created_at: op.created_at })
            .select("id")
            .single();
          if (error) throw error;
          if (data?.id && data.id !== op.localId) {
            replaceMissionIdInQueueAndCache(userId, op.localId, data.id);
          }
        } else if (op.type === "updateMission") {
          const { error } = await supabase
            .from("missions")
            .update(op.values)
            .eq("id", op.missionId);
          if (error) throw error;
        } else if (op.type === "deleteMission") {
          const { error } = await supabase.from("missions").delete().eq("id", op.missionId);
          if (error) throw error;
        } else if (op.type === "toggleMissionSingle") {
          const { error } = await supabase
            .from("missions")
            .update({ is_completed: op.nextCompleted, completed_at: op.completedAt })
            .eq("id", op.missionId);
          if (error) throw error;
        } else if (op.type === "toggleMissionOccurrence") {
          if (op.nextCompleted) {
            const { error } = await supabase
              .from("mission_completions")
              .insert({ mission_id: op.missionId, occurrence_date: op.occurrenceDate })
              .select("id")
              .single();
            if (error && error.code !== "23505") throw error;
          } else {
            const { error } = await supabase
              .from("mission_completions")
              .delete()
              .eq("mission_id", op.missionId)
              .eq("occurrence_date", op.occurrenceDate);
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
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["habits"] }),
          queryClient.invalidateQueries({ queryKey: ["focus-sessions"] }),
          queryClient.invalidateQueries({ queryKey: ["mission-objectives"] }),
          queryClient.invalidateQueries({ queryKey: ["missions"] }),
          queryClient.invalidateQueries({ queryKey: ["mission-completions"] }),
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