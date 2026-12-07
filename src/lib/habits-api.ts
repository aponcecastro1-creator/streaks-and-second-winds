import { useState } from "react";
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Database } from "@/integrations/supabase/types";
import { localDb, type OutboxPayload } from "./local-db";
import { localToday } from "./habit-engine";
import { getSessionFast, syncPending } from "./sync";

export type HabitRow = Database["public"]["Tables"]["habits"]["Row"];
export type HabitWithChecks = HabitRow & { habit_checks: { check_date: string }[] };

export interface HabitFormValues {
  name: string;
  identity_label: string;
  counterpart_label: string;
  goal_days: number;
  icon: string;
  consequences: string | null;
}

async function enqueue(op: OutboxPayload): Promise<void> {
  await localDb.outbox.add({ ...op, createdAt: new Date().toISOString(), retries: 0 });
  if (typeof navigator === "undefined" || navigator.onLine) {
    void syncPending().catch(() => {});
  }
}

export const habitsQueryOptions = () =>
  queryOptions({
    queryKey: ["habits"],
    queryFn: async (): Promise<HabitWithChecks[]> => {
      if (typeof navigator !== "undefined" && navigator.onLine) {
        void syncPending().catch(() => {});
      }
      return localDb.habits.orderBy("created_at").toArray();
    },
  });

export function useCreateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: HabitFormValues) => {
      const id = crypto.randomUUID();
      const start_date = localToday();
      const { data: sessionData } = await getSessionFast(800);
      const userId = sessionData.session?.user.id ?? "";

      await localDb.habits.put({
        ...values,
        id,
        start_date,
        created_at: new Date().toISOString(),
        user_id: userId,
        habit_checks: [],
      });
      await enqueue({
        type: "insert-habit",
        habit: { ...values, id, start_date, ...(userId ? { user_id: userId } : {}) },
      });
      return { id };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["habits"] });
    },
  });
}

export function useUpdateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: HabitFormValues }) => {
      await localDb.habits.update(id, (habit) => {
        Object.assign(habit, values);
      });
      await enqueue({ type: "update-habit", habitId: id, values });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["habits"] });
    },
  });
}

export function useDeleteHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await localDb.habits.delete(id);
      await localDb.outbox
        .filter((op) =>
          op.type === "insert-habit" ? op.habit.id === id : "habitId" in op && op.habitId === id,
        )
        .delete();
      await enqueue({ type: "delete-habit", habitId: id });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["habits"] });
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
    try {
      const habit = await localDb.habits.get(habitId);
      if (habit) {
        const exists = habit.habit_checks.some((c) => c.check_date === date);
        const habit_checks = checked
          ? habit.habit_checks.filter((c) => c.check_date !== date)
          : exists
            ? habit.habit_checks
            : [...habit.habit_checks, { check_date: date }];
        await localDb.habits.update(habitId, { habit_checks });
      }
      await enqueue({ type: "set-check", habitId, date, checked: !checked });
      void qc.invalidateQueries({ queryKey: ["habits"] });
    } finally {
      setIsPending(false);
    }
  };

  return { mutateAsync, isPending };
}