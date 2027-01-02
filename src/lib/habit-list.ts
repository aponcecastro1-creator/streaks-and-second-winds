import { normalizeHabitPriority, type HabitPriority } from "./habit-priority";

export type HabitFilter = "all" | HabitPriority;

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const HABIT_ORDER_PREFIX = "balance:habit-order:";

export function filterHabits<T>(
  habits: readonly T[],
  filter: HabitFilter,
  getPriority: (habit: T) => string | null | undefined,
): T[] {
  if (filter === "all") return [...habits];
  return habits.filter((habit) => normalizeHabitPriority(getPriority(habit)) === filter);
}

export function sortHabitsForToday<T>(
  habits: readonly T[],
  isCheckedToday: (habit: T) => boolean,
): T[] {
  return habits
    .map((habit, index) => ({ habit, index, checked: isCheckedToday(habit) }))
    .sort((a, b) => Number(a.checked) - Number(b.checked) || a.index - b.index)
    .map(({ habit }) => habit);
}

export function applyHabitOrder<T extends { id: string }>(
  habits: readonly T[],
  orderIds: readonly string[],
): T[] {
  if (orderIds.length === 0) return [...habits];

  const byId = new Map(habits.map((habit) => [habit.id, habit]));
  const ordered: T[] = [];
  const seen = new Set<string>();

  for (const id of orderIds) {
    const habit = byId.get(id);
    if (!habit || seen.has(id)) continue;
    seen.add(id);
    ordered.push(habit);
  }

  for (const habit of habits) {
    if (!seen.has(habit.id)) {
      ordered.push(habit);
    }
  }

  return ordered;
}

export function moveHabitId(ids: readonly string[], activeId: string, toIndex: number): string[] {
  const fromIndex = ids.indexOf(activeId);
  if (fromIndex === -1 || ids.length === 0) return [...ids];

  const clamped = Math.max(0, Math.min(ids.length - 1, toIndex));
  if (fromIndex === clamped) return [...ids];

  const next = [...ids];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(clamped, 0, moved);
  }
  return next;
}

export function mergeVisibleHabitOrder(
  fullIds: readonly string[],
  visibleReorderedIds: readonly string[],
): string[] {
  const visibleSet = new Set(visibleReorderedIds);
  const queue = [...visibleReorderedIds];
  const merged = fullIds.map((id) => (visibleSet.has(id) ? (queue.shift() ?? id) : id));

  while (queue.length > 0) {
    const remaining = queue.shift();
    if (remaining !== undefined) merged.push(remaining);
  }

  return merged;
}

export function resolveDragTargetIndex(
  slots: readonly RectLike[],
  activeIndex: number,
  pointerX: number,
  pointerY: number,
): number {
  const active = slots[activeIndex];
  if (!active || slots.length <= 1) return activeIndex;

  const activeHeight = active.bottom - active.top;
  const centerX = (r: RectLike) => (r.left + r.right) / 2;
  const centerY = (r: RectLike) => (r.top + r.bottom) / 2;

  for (let i = 0; i < slots.length; i++) {
    if (i === activeIndex) continue;
    const slot = slots[i];
    const slotHeight = slot.bottom - slot.top;
    const overlapY = Math.min(active.bottom, slot.bottom) - Math.max(active.top, slot.top);
    const sameRow = overlapY > Math.min(activeHeight, slotHeight) * 0.35;
    if (!sameRow) continue;

    const withinRowY =
      pointerY >= Math.min(active.top, slot.top) - 16 &&
      pointerY <= Math.max(active.bottom, slot.bottom) + 16;
    if (!withinRowY) continue;

    if (i > activeIndex && pointerX > centerX(slot)) return i;
    if (i < activeIndex && pointerX < centerX(slot)) return i;
  }

  let bestIndex = activeIndex;
  let bestScore = Infinity;

  for (let i = 0; i < slots.length; i++) {
    if (i === activeIndex) continue;
    const slot = slots[i];
    const slotHeight = slot.bottom - slot.top;
    const overlapY = Math.min(active.bottom, slot.bottom) - Math.max(active.top, slot.top);
    const sameRow = overlapY > Math.min(activeHeight, slotHeight) * 0.35;
    if (sameRow) continue;

    const crossedDown = i > activeIndex && pointerY > centerY(slot);
    const crossedUp = i < activeIndex && pointerY < centerY(slot);
    if (!crossedDown && !crossedUp) continue;

    const dx = Math.abs(pointerX - centerX(slot));
    const dy = Math.abs(pointerY - centerY(slot));
    const score = dy + dx * 1.5;

    if (score < bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  return bestIndex;
}

export function readHabitOrder(userId: string): string[] {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const raw = window.localStorage.getItem(`${HABIT_ORDER_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.length > 0);
  } catch {
    return [];
  }
}

export function saveHabitOrder(userId: string, orderIds: readonly string[]): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(`${HABIT_ORDER_PREFIX}${userId}`, JSON.stringify(orderIds));
  } catch {
    // Storage is optional; ordering still works in memory.
  }
}
