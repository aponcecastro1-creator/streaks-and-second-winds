import { useState } from "react";
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { localToday } from "./habit-engine";
import { normalizeHabitPriority, type HabitPriority } from "./habit-priority";
import {
  clearHabitTrash,
  pushHabitToTrash,
  readHabitTrash,
  removeHabitFromTrash,
  type DeletedHabitEntry,
} from "./habit-trash";
import {
  createHabitOffline,
  deleteHabitOffline,
  getCachedUserIdSync,
  getCurrentUserId,
  hasOfflineHabitsCache,
  hasPendingOfflineOperations,
  isOfflineOrNetworkError,
  readOfflineHabits,
  restoreHabitOffline,
  saveOfflineHabits,
  syncOfflineQueue,
  toggleCheckOffline,
  updateHabitOffline,
} from "./offline-sync";

export type HabitRow = Database["public"]["Tables"]["habits"]["Row"];
export type HabitWithChecks = HabitRow & { habit_checks: { check_date: string }[] };

export interface HabitFormValues {
  name: string;
  identity_label: string;
  counterpart_label: string;
  goal_days: number;
  icon: string;
  consequences: string | null;
  priority: HabitPriority;
}

export const habitsQueryOptions = () =>
  queryOptions({
    queryKey: ["habits"],
    staleTime: 30_000,
    gcTime: 1000 * 60 * 60 * 24,
    initialData: () => {
      const userId = getCachedUserIdSync();
      return userId && hasOfflineHabitsCache(userId) ? readOfflineHabits(userId) : undefined;
    },
    initialDataUpdatedAt: 0,
    queryFn: async (): Promise<HabitWithChecks[]> => {
      const userId = await getCurrentUserId();
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return userId ? readOfflineHabits(userId) : [];
      }
      try {
        await syncOfflineQueue();
        if (userId && hasPendingOfflineOperations(userId)) {
          return readOfflineHabits(userId);
        }
        const { data, error } = await supabase
          .from("habits")
          .select("*, habit_checks(check_date)")
          .order("created_at", { ascending: true });
        if (error) throw error;
        const rows = ((data ?? []) as HabitWithChecks[]).map((row) => ({
          ...row,
          priority: normalizeHabitPriority(row.priority),
        }));
        if (userId) saveOfflineHabits(userId, rows);
        return rows;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          return readOfflineHabits(userId);
        }
        throw error;
      }
    },
  });

export const habitTrashQueryOptions = () =>
  queryOptions({
    queryKey: ["habits-trash"],
    queryFn: async (): Promise<DeletedHabitEntry[]> => {
      const userId = await getCurrentUserId();
      return userId ? readHabitTrash(userId) : [];
    },
    staleTime: Infinity,
  });

export function useCreateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: HabitFormValues) => {
      const startDate = localToday();
      const userId = await getCurrentUserId();

      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        const created = createHabitOffline(userId, values, startDate);
        qc.setQueryData<HabitWithChecks[]>(["habits"], (old) => [...(old ?? []), created]);
        return { id: created.id };
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return runOffline();
      }

      try {
        const { data, error } = await supabase
          .from("habits")
          .insert({ ...values, start_date: startDate })
          .select("*, habit_checks(check_date)")
          .single();
        if (error) throw error;

        const created: HabitWithChecks = {
          ...(data as HabitRow),
          habit_checks: Array.isArray(
            (data as { habit_checks?: { check_date: string }[] }).habit_checks,
          )
            ? (data as { habit_checks: { check_date: string }[] }).habit_checks
            : [],
        };

        qc.setQueryData<HabitWithChecks[]>(["habits"], (old) => {
          const list = old ?? [];
          return list.some((h) => h.id === created.id) ? list : [...list, created];
        });
        if (userId) {
          const next = qc.getQueryData<HabitWithChecks[]>(["habits"]);
          if (next) saveOfflineHabits(userId, next);
        }
        return created;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          return runOffline();
        }
        throw error;
      }
    },
    onSuccess: () => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["habits"] });
      }
    },
  });
}

export function useUpdateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: HabitFormValues }) => {
      const userId = await getCurrentUserId();

      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        updateHabitOffline(userId, id, values);
        qc.setQueryData<HabitWithChecks[]>(["habits"], (old) =>
          old?.map((h) => (h.id === id ? { ...h, ...values } : h)),
        );
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        runOffline();
        return;
      }

      try {
        const { error } = await supabase.from("habits").update(values).eq("id", id);
        if (error) throw error;
        qc.setQueryData<HabitWithChecks[]>(["habits"], (old) =>
          old?.map((h) => (h.id === id ? { ...h, ...values } : h)),
        );
        if (userId) {
          const next = qc.getQueryData<HabitWithChecks[]>(["habits"]);
          if (next) saveOfflineHabits(userId, next);
        }
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          runOffline();
          return;
        }
        throw error;
      }
    },
    onSuccess: () => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["habits"] });
      }
    },
  });
}

export function useUpdateHabitPriority() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      habit,
      priority,
    }: {
      habit: HabitWithChecks;
      priority: HabitPriority;
    }) => {
      const nextPriority = normalizeHabitPriority(priority);
      const userId = await getCurrentUserId();
      const fullValues: HabitFormValues = {
        name: habit.name,
        identity_label: habit.identity_label,
        counterpart_label: habit.counterpart_label,
        goal_days: habit.goal_days,
        icon: habit.icon,
        consequences: habit.consequences,
        priority: nextPriority,
      };

      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        updateHabitOffline(userId, habit.id, fullValues);
        qc.setQueryData<HabitWithChecks[]>(["habits"], (old) =>
          old?.map((h) => (h.id === habit.id ? { ...h, priority: nextPriority } : h)),
        );
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        runOffline();
        return nextPriority;
      }

      try {
        const { error } = await supabase
          .from("habits")
          .update({ priority: nextPriority })
          .eq("id", habit.id);
        if (error) throw error;
        if (userId) {
          const next = qc.getQueryData<HabitWithChecks[]>(["habits"]);
          if (next) saveOfflineHabits(userId, next);
        }
        return nextPriority;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          runOffline();
          return nextPriority;
        }
        throw error;
      }
    },
    onMutate: async ({ habit, priority }) => {
      const nextPriority = normalizeHabitPriority(priority);
      await qc.cancelQueries({ queryKey: ["habits"] });
      const previous = qc.getQueryData<HabitWithChecks[]>(["habits"]);
      qc.setQueryData<HabitWithChecks[]>(["habits"], (old) =>
        old?.map((h) => (h.id === habit.id ? { ...h, priority: nextPriority } : h)),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        qc.setQueryData(["habits"], context.previous);
      }
    },
    onSettled: () => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["habits"] });
      }
    },
  });
}

export function useDeleteHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const userId = await getCurrentUserId();
      const snapshot =
        qc.getQueryData<HabitWithChecks[]>(["habits"])?.find((h) => h.id === id) ??
        (userId ? readOfflineHabits(userId).find((h) => h.id === id) : undefined);

      const archiveToTrash = () => {
        if (!userId || !snapshot) return;
        const nextTrash = pushHabitToTrash(userId, snapshot);
        qc.setQueryData<DeletedHabitEntry[]>(["habits-trash"], nextTrash);
      };

      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        deleteHabitOffline(userId, id);
        qc.setQueryData<HabitWithChecks[]>(["habits"], (old) => old?.filter((h) => h.id !== id));
        archiveToTrash();
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        runOffline();
        return;
      }

      try {
        const { error } = await supabase.from("habits").delete().eq("id", id);
        if (error) throw error;
        qc.setQueryData<HabitWithChecks[]>(["habits"], (old) => old?.filter((h) => h.id !== id));
        if (userId) {
          const next = qc.getQueryData<HabitWithChecks[]>(["habits"]);
          if (next) saveOfflineHabits(userId, next);
        }
        archiveToTrash();
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          runOffline();
          return;
        }
        throw error;
      }
    },
    onSuccess: () => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["habits"] });
      }
    },
  });
}

export function useRestoreHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (entry: DeletedHabitEntry) => {
      const userId = await getCurrentUserId();
      if (!userId) throw new Error("Sin sesión local");

      const checkDates = Array.from(new Set(entry.habit.habit_checks.map((c) => c.check_date)));

      const finalizeRestore = (restored: HabitWithChecks) => {
        qc.setQueryData<HabitWithChecks[]>(["habits"], (old) => {
          const list = old ?? [];
          return list.some((h) => h.id === restored.id) ? list : [...list, restored];
        });
        const nextHabits = qc.getQueryData<HabitWithChecks[]>(["habits"]);
        if (nextHabits) saveOfflineHabits(userId, nextHabits);
        const nextTrash = removeHabitFromTrash(userId, entry.trashId);
        qc.setQueryData<DeletedHabitEntry[]>(["habits-trash"], nextTrash);
        return restored;
      };

      const runOffline = () => {
        const restored = restoreHabitOffline(userId, entry.habit);
        return finalizeRestore(restored);
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return runOffline();
      }

      try {
        const { data, error } = await supabase
          .from("habits")
          .insert({
            name: entry.habit.name,
            identity_label: entry.habit.identity_label,
            counterpart_label: entry.habit.counterpart_label,
            goal_days: entry.habit.goal_days,
            icon: entry.habit.icon,
            consequences: entry.habit.consequences,
            priority: normalizeHabitPriority(entry.habit.priority),
            start_date: entry.habit.start_date,
            created_at: entry.habit.created_at,
          })
          .select("*")
          .single();
        if (error) throw error;

        const createdRow = data as HabitRow;
        if (checkDates.length > 0) {
          const { error: checksError } = await supabase
            .from("habit_checks")
            .insert(checkDates.map((check_date) => ({ habit_id: createdRow.id, check_date })));
          if (checksError) throw checksError;
        }

        const restored: HabitWithChecks = {
          ...createdRow,
          habit_checks: checkDates.map((check_date) => ({ check_date })),
        };
        return finalizeRestore(restored);
      } catch (error) {
        if (isOfflineOrNetworkError(error)) {
          return runOffline();
        }
        throw error;
      }
    },
    onSuccess: () => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["habits"] });
      }
    },
  });
}

export function useRemoveTrashHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (trashId: string) => {
      const userId = await getCurrentUserId();
      if (!userId) return;
      const nextTrash = removeHabitFromTrash(userId, trashId);
      qc.setQueryData<DeletedHabitEntry[]>(["habits-trash"], nextTrash);
    },
  });
}

export function useClearHabitTrash() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const userId = await getCurrentUserId();
      if (!userId) return;
      const nextTrash = clearHabitTrash(userId);
      qc.setQueryData<DeletedHabitEntry[]>(["habits-trash"], nextTrash);
    },
  });
}

interface ToggleCheckInput {
  habitId: string;
  date: string;
  checked: boolean;
}

export function useToggleCheck() {
  const qc = useQueryClient();
  const [isPending, setIsPending] = useState(false);

  const mutateAsync = async ({ habitId, date, checked }: ToggleCheckInput) => {
    setIsPending(true);
    await qc.cancelQueries({ queryKey: ["habits"] });
    const previous = qc.getQueryData<HabitWithChecks[]>(["habits"]);
    const nextChecked = !checked;

    const updated = previous?.map((habit) =>
      habit.id !== habitId
        ? habit
        : {
            ...habit,
            habit_checks: checked
              ? habit.habit_checks.filter((check) => check.check_date !== date)
              : [...habit.habit_checks, { check_date: date }],
          },
    );
    qc.setQueryData<HabitWithChecks[]>(["habits"], updated);

    const userId = await getCurrentUserId();
    if (userId && updated) {
      saveOfflineHabits(userId, updated);
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (userId) toggleCheckOffline(userId, habitId, date, nextChecked);
      setIsPending(false);
      return;
    }

    try {
      if (checked) {
        const { error } = await supabase
          .from("habit_checks")
          .delete()
          .eq("habit_id", habitId)
          .eq("check_date", date);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("habit_checks")
          .insert({ habit_id: habitId, check_date: date })
          .select("check_date")
          .single();
        if (error && error.code !== "23505") throw error;
      }
    } catch (error) {
      if (userId && isOfflineOrNetworkError(error)) {
        toggleCheckOffline(userId, habitId, date, nextChecked);
        return;
      }
      if (previous) {
        qc.setQueryData(["habits"], previous);
        if (userId) saveOfflineHabits(userId, previous);
      }
      throw error;
    } finally {
      setIsPending(false);
    }
  };

  return { mutateAsync, isPending };
}
