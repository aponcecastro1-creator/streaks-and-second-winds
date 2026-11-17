import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { localToday } from "./habit-engine";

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
      const { data, error } = await supabase
        .from("habits")
        .select("*, habit_checks(check_date)")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as HabitWithChecks[];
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

export function useToggleCheck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ habitId, date, checked }: { habitId: string; date: string; checked: boolean }) => {
      if (checked) {
        const { error } = await supabase
          .from("habit_checks")
          .delete()
          .eq("habit_id", habitId)
          .eq("check_date", date);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("habit_checks").insert({ habit_id: habitId, check_date: date });
        if (error && error.code !== "23505") throw error;
      }
    },
    onMutate: async ({ habitId, date, checked }) => {
      await qc.cancelQueries({ queryKey: ["habits"] });
      const previous = qc.getQueryData<HabitWithChecks[]>(["habits"]);
      qc.setQueryData<HabitWithChecks[]>(["habits"], (old) =>
        old?.map((h) =>
          h.id !== habitId
            ? h
            : {
                ...h,
                habit_checks: checked
                  ? h.habit_checks.filter((c) => c.check_date !== date)
                  : [...h.habit_checks, { check_date: date }],
              },
        ),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(["habits"], ctx.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["habits"] }),
  });
}
