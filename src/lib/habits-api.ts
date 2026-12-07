import { useState } from "react";
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { localToday } from "./habit-engine";
import { localDb } from "./local-db";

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

export const habitsQueryOptions = () =>
  queryOptions({
    queryKey: ["habits"],
    queryFn: async (): Promise<HabitWithChecks[]> => {
      try {
        const { data, error } = await supabase
          .from("habits")
          .select("*, habit_checks(check_date)")
          .order("created_at", { ascending: true });
        if (error) throw error;
        const rows = (data ?? []) as HabitWithChecks[];
        await localDb.habits.clear();
        await localDb.habits.bulkPut(rows);
        return rows;
      } catch (err) {
        const cached = await localDb.habits.orderBy("created_at").toArray();
        if (cached.length > 0) return cached;
        throw err;
      }
    },
  });

export function useCreateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: HabitFormValues) => {
      const { data, error } = await supabase
        .from("habits")
        .insert({ ...values, start_date: localToday() })
        .select("id")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["habits"] }),
  });
}

export function useUpdateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: HabitFormValues }) => {
      const { error } = await supabase.from("habits").update(values).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["habits"] }),
  });
}

export function useDeleteHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("habits").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["habits"] }),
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

    qc.setQueryData<HabitWithChecks[]>(["habits"], (old) =>
      old?.map((habit) =>
        habit.id !== habitId
          ? habit
          : {
              ...habit,
              habit_checks: checked
                ? habit.habit_checks.filter((check) => check.check_date !== date)
                : [...habit.habit_checks, { check_date: date }],
            },
      ),
    );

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
      if (previous) qc.setQueryData(["habits"], previous);
      throw error;
    } finally {
      setIsPending(false);
    }
  };

  return { mutateAsync, isPending };
}
