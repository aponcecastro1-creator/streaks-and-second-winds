import type { HabitWithChecks } from "./habits-api";

export interface DeletedHabitEntry {
  trashId: string;
  deletedAt: string;
  habit: HabitWithChecks;
}

const TRASH_PREFIX = "balance:habits-trash:";
const MAX_TRASH_ITEMS = 30;

function trashUid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `trash-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function addEntryToTrashList(
  list: DeletedHabitEntry[],
  habit: HabitWithChecks,
  deletedAt = new Date().toISOString(),
): DeletedHabitEntry[] {
  const clonedHabit: HabitWithChecks = {
    ...habit,
    habit_checks: habit.habit_checks.map((c) => ({ check_date: c.check_date })),
  };
  const nextEntry: DeletedHabitEntry = {
    trashId: trashUid(),
    deletedAt,
    habit: clonedHabit,
  };
  const filtered = list.filter((item) => item.habit.id !== habit.id);
  return [nextEntry, ...filtered].slice(0, MAX_TRASH_ITEMS);
}

export function removeEntryFromTrashList(
  list: DeletedHabitEntry[],
  trashId: string,
): DeletedHabitEntry[] {
  return list.filter((item) => item.trashId !== trashId);
}

export function readHabitTrash(userId: string): DeletedHabitEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`${TRASH_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DeletedHabitEntry =>
        Boolean(item && typeof item === "object" && "trashId" in item && "habit" in item),
    );
  } catch {
    return [];
  }
}

export function saveHabitTrash(userId: string, entries: DeletedHabitEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${TRASH_PREFIX}${userId}`, JSON.stringify(entries));
  } catch {
    // Storage optional
  }
}

export function pushHabitToTrash(userId: string, habit: HabitWithChecks): DeletedHabitEntry[] {
  const next = addEntryToTrashList(readHabitTrash(userId), habit);
  saveHabitTrash(userId, next);
  return next;
}

export function removeHabitFromTrash(userId: string, trashId: string): DeletedHabitEntry[] {
  const next = removeEntryFromTrashList(readHabitTrash(userId), trashId);
  saveHabitTrash(userId, next);
  return next;
}

export function clearHabitTrash(userId: string): DeletedHabitEntry[] {
  saveHabitTrash(userId, []);
  return [];
}