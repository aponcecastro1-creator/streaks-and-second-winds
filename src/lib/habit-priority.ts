export type HabitPriority = "vital" | "enfoque" | "crecimiento";

export const DEFAULT_HABIT_PRIORITY: HabitPriority = "enfoque";

export interface HabitPriorityMeta {
  id: HabitPriority;
  label: string;
  shortLabel: string;
  description: string;
  filterDescription: string;
  badgeClass: string;
  activeClass: string;
}

export const HABIT_PRIORITIES: readonly HabitPriorityMeta[] = [
  {
    id: "vital",
    label: "Vital",
    shortLabel: "V",
    description: "Base física y mental indispensable",
    filterDescription: "Base de energía y salud",
    badgeClass: "border-sky-400/30 bg-sky-500/10 text-sky-300",
    activeClass: "border-sky-400/70 bg-sky-500/15 text-sky-200",
  },
  {
    id: "enfoque",
    label: "Enfoque",
    shortLabel: "E",
    description: "Control, calma y disciplina diaria",
    filterDescription: "Control y disciplina",
    badgeClass: "border-violet-400/30 bg-violet-500/10 text-violet-300",
    activeClass: "border-violet-400/70 bg-violet-500/15 text-violet-200",
  },
  {
    id: "crecimiento",
    label: "Crecimiento",
    shortLabel: "C",
    description: "Aprendizaje y mejora a largo plazo",
    filterDescription: "Aprendizaje y desarrollo",
    badgeClass: "border-emerald-400/30 bg-emerald-500/10 text-emerald-300",
    activeClass: "border-emerald-400/70 bg-emerald-500/15 text-emerald-200",
  },
];

export function isHabitPriority(value: unknown): value is HabitPriority {
  return value === "vital" || value === "enfoque" || value === "crecimiento";
}

export function normalizeHabitPriority(value?: string | null): HabitPriority {
  return isHabitPriority(value) ? value : DEFAULT_HABIT_PRIORITY;
}

export function getHabitPriorityMeta(value?: string | null): HabitPriorityMeta {
  const normalized = normalizeHabitPriority(value);
  return HABIT_PRIORITIES.find((item) => item.id === normalized) ?? HABIT_PRIORITIES[1]!;
}

export function countHabitsByPriority<T extends { priority?: string | null }>(
  habits: readonly T[],
): Record<HabitPriority, number> {
  const counts: Record<HabitPriority, number> = {
    vital: 0,
    enfoque: 0,
    crecimiento: 0,
  };
  for (const habit of habits) {
    counts[normalizeHabitPriority(habit.priority)] += 1;
  }
  return counts;
}