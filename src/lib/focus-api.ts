import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type FocusMode = "timer" | "stopwatch";
export type FocusSessionRow = Database["public"]["Tables"]["focus_sessions"]["Row"];

export interface CreateFocusSessionInput {
  habit_id: string | null;
  duration_seconds: number;
  mode: FocusMode;
  label: string | null;
  completed_at?: string;
}

export const focusSessionsQueryOptions = () =>
  queryOptions({
    queryKey: ["focus-sessions"],
    queryFn: async (): Promise<FocusSessionRow[]> => {
      const yearStartIso = new Date(new Date().getFullYear(), 0, 1).toISOString();
      const { data, error } = await supabase
        .from("focus_sessions")
        .select("*")
        .gte("completed_at", yearStartIso)
        .order("completed_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return (data ?? []) as FocusSessionRow[];
    },
  });

export function useCreateFocusSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateFocusSessionInput): Promise<FocusSessionRow> => {
      const completedAt = input.completed_at ?? new Date().toISOString();
      const { data, error } = await supabase
        .from("focus_sessions")
        .insert({
          habit_id: input.habit_id,
          duration_seconds: input.duration_seconds,
          mode: input.mode,
          label: input.label,
          completed_at: completedAt,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data as FocusSessionRow;
    },
    onSuccess: (row) => {
      qc.setQueryData<FocusSessionRow[]>(["focus-sessions"], (old) => [
        row,
        ...(old ?? []).filter((item) => item.id !== row.id),
      ]);
      void qc.invalidateQueries({ queryKey: ["focus-sessions"] });
    },
  });
}

export function useDeleteFocusSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("focus_sessions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, id) => {
      qc.setQueryData<FocusSessionRow[]>(["focus-sessions"], (old) =>
        old?.filter((s) => s.id !== id),
      );
      void qc.invalidateQueries({ queryKey: ["focus-sessions"] });
    },
  });
}