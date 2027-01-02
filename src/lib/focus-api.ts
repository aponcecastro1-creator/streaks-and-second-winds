import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  createFocusSessionOffline,
  deleteFocusSessionOffline,
  getCachedUserIdSync,
  getCurrentUserId,
  hasOfflineFocusCache,
  hasPendingOfflineOperations,
  isOfflineOrNetworkError,
  readOfflineFocusSessions,
  saveOfflineFocusSessions,
  syncOfflineQueue,
  type FocusMode,
  type FocusSessionRow,
} from "./offline-sync";

export type { FocusMode, FocusSessionRow };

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
    staleTime: 30_000,
    gcTime: 1000 * 60 * 60 * 24,
    initialData: () => {
      const userId = getCachedUserIdSync();
      return userId && hasOfflineFocusCache(userId) ? readOfflineFocusSessions(userId) : undefined;
    },
    initialDataUpdatedAt: 0,
    queryFn: async (): Promise<FocusSessionRow[]> => {
      const userId = await getCurrentUserId();
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return userId ? readOfflineFocusSessions(userId) : [];
      }
      try {
        await syncOfflineQueue();
        if (userId && hasPendingOfflineOperations(userId)) {
          return readOfflineFocusSessions(userId);
        }
        const PAGE_SIZE = 1000;
        const rows: FocusSessionRow[] = [];
        for (let from = 0; ; from += PAGE_SIZE) {
          const { data, error } = await supabase
            .from("focus_sessions")
            .select("*")
            .order("completed_at", { ascending: false })
            .order("id", { ascending: false })
            .range(from, from + PAGE_SIZE - 1);
          if (error) throw error;
          const batch = (data ?? []) as FocusSessionRow[];
          rows.push(...batch);
          if (batch.length < PAGE_SIZE) break;
        }
        if (userId) saveOfflineFocusSessions(userId, rows);
        return rows;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          return readOfflineFocusSessions(userId);
        }
        throw error;
      }
    },
  });

export function useCreateFocusSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateFocusSessionInput): Promise<FocusSessionRow> => {
      const userId = await getCurrentUserId();
      const completedAt = input.completed_at ?? new Date().toISOString();

      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        const created = createFocusSessionOffline(userId, { ...input, completed_at: completedAt });
        qc.setQueryData<FocusSessionRow[]>(["focus-sessions"], (old) => [created, ...(old ?? [])]);
        return created;
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return runOffline();
      }

      try {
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

        const row = data as FocusSessionRow;
        qc.setQueryData<FocusSessionRow[]>(["focus-sessions"], (old) => {
          const next = [row, ...(old ?? []).filter((item) => item.id !== row.id)];
          if (userId) saveOfflineFocusSessions(userId, next);
          return next;
        });
        return row;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          return runOffline();
        }
        throw error;
      }
    },
    onSuccess: () => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["focus-sessions"] });
      }
    },
  });
}

export function useDeleteFocusSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const userId = await getCurrentUserId();

      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        deleteFocusSessionOffline(userId, id);
        qc.setQueryData<FocusSessionRow[]>(["focus-sessions"], (old) =>
          old?.filter((s) => s.id !== id),
        );
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        runOffline();
        return;
      }

      try {
        const { error } = await supabase.from("focus_sessions").delete().eq("id", id);
        if (error) throw error;
        qc.setQueryData<FocusSessionRow[]>(["focus-sessions"], (old) => {
          const next = old?.filter((s) => s.id !== id);
          if (userId && next) saveOfflineFocusSessions(userId, next);
          return next;
        });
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
        void qc.invalidateQueries({ queryKey: ["focus-sessions"] });
      }
    },
  });
}
