import { useEffect, useState } from "react";
import { queryOptions, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { playCompletionSound } from "./completion-sound";
import {
  isSpontaneousObjective,
  normalizeQuadrant,
  normalizeScheduleType,
  SPONTANEOUS_MISSION_TITLE,
} from "./mission-engine";
import { syncNativeMissionReminders } from "./mission-reminders";
import {
  createMissionOffline,
  createObjectiveOffline,
  deleteMissionOffline,
  deleteObjectiveOffline,
  getCurrentUserId,
  isOfflineOrNetworkError,
  readOfflineMissionCompletions,
  readOfflineMissions,
  readOfflineObjectives,
  saveOfflineMissionCompletions,
  saveOfflineMissions,
  saveOfflineObjectives,
  syncOfflineQueue,
  toggleMissionOccurrenceOffline,
  toggleMissionSingleOffline,
  updateMissionOffline,
  updateObjectiveOffline,
  type MissionCompletionRow,
  type MissionOfflineInput,
  type MissionObjectiveRow,
  type MissionRow,
  type ObjectiveOfflineInput,
} from "./offline-sync";

export type {
  MissionCompletionRow,
  MissionObjectiveRow,
  MissionRow,
} from "./offline-sync";

export type ObjectiveFormValues = ObjectiveOfflineInput;
export type MissionFormValues = MissionOfflineInput;

const ensuredSpontaneousUsers = new Set<string>();
const ensuringSpontaneousPromises = new Map<string, Promise<void>>();

const SPONTANEOUS_DEFAULT_PAYLOAD: ObjectiveFormValues = {
  title: SPONTANEOUS_MISSION_TITLE,
  description: "Tareas rápidas sin una misión específica.",
  quadrant: "q2",
  color: "#64748b",
  icon: "sparkles",
};

export function syncRemindersFromCache(qc: QueryClient): void {
  const missions = qc.getQueryData<MissionRow[]>(["missions"]);
  const objectives = qc.getQueryData<MissionObjectiveRow[]>(["mission-objectives"]);
  const completions = qc.getQueryData<MissionCompletionRow[]>(["mission-completions"]);
  if (missions && objectives && completions) {
    void syncNativeMissionReminders(missions, objectives, completions);
  }
}

export function useEnsureSpontaneousObjective(objectives: MissionObjectiveRow[]): void {
  const qc = useQueryClient();

  useEffect(() => {
    if (objectives.some((o) => isSpontaneousObjective(o))) return;

    let cancelled = false;
    void (async () => {
      const userId = await getCurrentUserId();
      if (!userId || cancelled) return;
      if (ensuredSpontaneousUsers.has(userId)) return;

      const existingPromise = ensuringSpontaneousPromises.get(userId);
      if (existingPromise) {
        await existingPromise;
        return;
      }

      const work = (async () => {
        const cached = qc.getQueryData<MissionObjectiveRow[]>(["mission-objectives"]) ?? [];
        if (cached.some((o) => isSpontaneousObjective(o))) {
          ensuredSpontaneousUsers.add(userId);
          return;
        }

        const createLocalFallback = () => {
          const created = createObjectiveOffline(userId, SPONTANEOUS_DEFAULT_PAYLOAD);
          qc.setQueryData<MissionObjectiveRow[]>(["mission-objectives"], (old) => {
            const list = old ?? [];
            return list.some((o) => isSpontaneousObjective(o)) ? list : [created, ...list];
          });
          ensuredSpontaneousUsers.add(userId);
        };

        if (typeof navigator !== "undefined" && !navigator.onLine) {
          createLocalFallback();
          return;
        }

        try {
          const { data: existing } = await supabase
            .from("mission_objectives")
            .select("*")
            .ilike("title", SPONTANEOUS_MISSION_TITLE)
            .limit(1);

          if (existing && existing.length > 0) {
            const row = existing[0] as MissionObjectiveRow;
            qc.setQueryData<MissionObjectiveRow[]>(["mission-objectives"], (old) => {
              const list = old ?? [];
              return list.some((o) => o.id === row.id || isSpontaneousObjective(o))
                ? list
                : [row, ...list];
            });
            ensuredSpontaneousUsers.add(userId);
            return;
          }

          const { data, error } = await supabase
            .from("mission_objectives")
            .insert(SPONTANEOUS_DEFAULT_PAYLOAD)
            .select("*")
            .single();

          if (error) throw error;
          const created = data as MissionObjectiveRow;
          qc.setQueryData<MissionObjectiveRow[]>(["mission-objectives"], (old) => {
            const list = old ?? [];
            return list.some((o) => o.id === created.id || isSpontaneousObjective(o))
              ? list
              : [created, ...list];
          });
          const next = qc.getQueryData<MissionObjectiveRow[]>(["mission-objectives"]);
          if (next) saveOfflineObjectives(userId, next);
          ensuredSpontaneousUsers.add(userId);
        } catch (error) {
          if (isOfflineOrNetworkError(error)) {
            createLocalFallback();
          }
        }
      })().finally(() => {
        ensuringSpontaneousPromises.delete(userId);
      });

      ensuringSpontaneousPromises.set(userId, work);
      await work;
    })();

    return () => {
      cancelled = true;
    };
  }, [objectives, qc]);
}

export const objectivesQueryOptions = () =>
  queryOptions({
    queryKey: ["mission-objectives"],
    queryFn: async (): Promise<MissionObjectiveRow[]> => {
      const userId = await getCurrentUserId();
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return userId ? readOfflineObjectives(userId) : [];
      }
      try {
        await syncOfflineQueue();
        const { data, error } = await supabase
          .from("mission_objectives")
          .select("*")
          .order("created_at", { ascending: true });
        if (error) throw error;
        const rows = (data ?? []) as MissionObjectiveRow[];
        if (userId) saveOfflineObjectives(userId, rows);
        return rows;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          return readOfflineObjectives(userId);
        }
        throw error;
      }
    },
  });

export const missionsQueryOptions = () =>
  queryOptions({
    queryKey: ["missions"],
    queryFn: async (): Promise<MissionRow[]> => {
      const userId = await getCurrentUserId();
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return userId ? readOfflineMissions(userId) : [];
      }
      try {
        await syncOfflineQueue();
        const { data, error } = await supabase
          .from("missions")
          .select("*")
          .order("due_date", { ascending: true })
          .order("created_at", { ascending: true });
        if (error) throw error;
        const rows = ((data ?? []) as MissionRow[]).map((m) => ({
          ...m,
          quadrant: normalizeQuadrant(m.quadrant),
          schedule_type: normalizeScheduleType(m),
          end_date: m.end_date ?? null,
          custom_dates: Array.isArray(m.custom_dates) ? m.custom_dates : [],
        }));
        if (userId) saveOfflineMissions(userId, rows);
        return rows;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          return readOfflineMissions(userId);
        }
        throw error;
      }
    },
  });

export const missionCompletionsQueryOptions = () =>
  queryOptions({
    queryKey: ["mission-completions"],
    queryFn: async (): Promise<MissionCompletionRow[]> => {
      const userId = await getCurrentUserId();
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return userId ? readOfflineMissionCompletions(userId) : [];
      }
      try {
        await syncOfflineQueue();
        const { data, error } = await supabase
          .from("mission_completions")
          .select("*")
          .order("occurrence_date", { ascending: false });
        if (error) throw error;
        const rows = (data ?? []) as MissionCompletionRow[];
        if (userId) saveOfflineMissionCompletions(userId, rows);
        return rows;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          return readOfflineMissionCompletions(userId);
        }
        throw error;
      }
    },
  });

export function useCreateObjective() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: ObjectiveFormValues): Promise<MissionObjectiveRow> => {
      const userId = await getCurrentUserId();
      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        const created = createObjectiveOffline(userId, values);
        qc.setQueryData<MissionObjectiveRow[]>(["mission-objectives"], (old) => [
          ...(old ?? []),
          created,
        ]);
        return created;
      };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return runOffline();
      }
      try {
        const { data, error } = await supabase
          .from("mission_objectives")
          .insert(values)
          .select("*")
          .single();
        if (error) throw error;
        const created = data as MissionObjectiveRow;
        qc.setQueryData<MissionObjectiveRow[]>(["mission-objectives"], (old) => {
          const list = old ?? [];
          return list.some((o) => o.id === created.id) ? list : [...list, created];
        });
        if (userId) {
          const next = qc.getQueryData<MissionObjectiveRow[]>(["mission-objectives"]);
          if (next) saveOfflineObjectives(userId, next);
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
      syncRemindersFromCache(qc);
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["mission-objectives"] });
      }
    },
  });
}

export function useUpdateObjective() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: ObjectiveFormValues }) => {
      const userId = await getCurrentUserId();
      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        updateObjectiveOffline(userId, id, values);
        qc.setQueryData<MissionObjectiveRow[]>(["mission-objectives"], (old) =>
          old?.map((o) => (o.id === id ? { ...o, ...values } : o)),
        );
      };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        runOffline();
        return;
      }
      try {
        const { error } = await supabase.from("mission_objectives").update(values).eq("id", id);
        if (error) throw error;
        qc.setQueryData<MissionObjectiveRow[]>(["mission-objectives"], (old) =>
          old?.map((o) => (o.id === id ? { ...o, ...values } : o)),
        );
        if (userId) {
          const next = qc.getQueryData<MissionObjectiveRow[]>(["mission-objectives"]);
          if (next) saveOfflineObjectives(userId, next);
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
      syncRemindersFromCache(qc);
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["mission-objectives"] });
      }
    },
  });
}

export function useDeleteObjective() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const userId = await getCurrentUserId();
      const applyLocalRemoval = () => {
        const currentMissions = qc.getQueryData<MissionRow[]>(["missions"]) ?? [];
        const removedIds = new Set(
          currentMissions.filter((m) => m.objective_id === id).map((m) => m.id),
        );
        qc.setQueryData<MissionObjectiveRow[]>(["mission-objectives"], (old) =>
          old?.filter((o) => o.id !== id),
        );
        qc.setQueryData<MissionRow[]>(["missions"], (old) =>
          old?.filter((m) => m.objective_id !== id),
        );
        qc.setQueryData<MissionCompletionRow[]>(["mission-completions"], (old) =>
          old?.filter((c) => !removedIds.has(c.mission_id)),
        );
      };
      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        deleteObjectiveOffline(userId, id);
        applyLocalRemoval();
      };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        runOffline();
        return;
      }
      try {
        const { error } = await supabase.from("mission_objectives").delete().eq("id", id);
        if (error) throw error;
        applyLocalRemoval();
        if (userId) {
          const nextObj = qc.getQueryData<MissionObjectiveRow[]>(["mission-objectives"]);
          const nextMis = qc.getQueryData<MissionRow[]>(["missions"]);
          const nextComp = qc.getQueryData<MissionCompletionRow[]>(["mission-completions"]);
          if (nextObj) saveOfflineObjectives(userId, nextObj);
          if (nextMis) saveOfflineMissions(userId, nextMis);
          if (nextComp) saveOfflineMissionCompletions(userId, nextComp);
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
      syncRemindersFromCache(qc);
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["mission-objectives"] });
        void qc.invalidateQueries({ queryKey: ["missions"] });
        void qc.invalidateQueries({ queryKey: ["mission-completions"] });
      }
    },
  });
}

export function useCreateMission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: MissionFormValues): Promise<MissionRow> => {
      const userId = await getCurrentUserId();
      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        const created = createMissionOffline(userId, values);
        qc.setQueryData<MissionRow[]>(["missions"], (old) => [...(old ?? []), created]);
        return created;
      };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return runOffline();
      }
      try {
        const { data, error } = await supabase
          .from("missions")
          .insert(values)
          .select("*")
          .single();
        if (error) throw error;
        const created = data as MissionRow;
        qc.setQueryData<MissionRow[]>(["missions"], (old) => {
          const list = old ?? [];
          return list.some((m) => m.id === created.id) ? list : [...list, created];
        });
        if (userId) {
          const next = qc.getQueryData<MissionRow[]>(["missions"]);
          if (next) saveOfflineMissions(userId, next);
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
      syncRemindersFromCache(qc);
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["missions"] });
      }
    },
  });
}

export function useUpdateMission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: MissionFormValues }) => {
      const userId = await getCurrentUserId();
      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        updateMissionOffline(userId, id, values);
        qc.setQueryData<MissionRow[]>(["missions"], (old) =>
          old?.map((m) => (m.id === id ? { ...m, ...values } : m)),
        );
      };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        runOffline();
        return;
      }
      try {
        const { error } = await supabase.from("missions").update(values).eq("id", id);
        if (error) throw error;
        qc.setQueryData<MissionRow[]>(["missions"], (old) =>
          old?.map((m) => (m.id === id ? { ...m, ...values } : m)),
        );
        if (userId) {
          const next = qc.getQueryData<MissionRow[]>(["missions"]);
          if (next) saveOfflineMissions(userId, next);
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
      syncRemindersFromCache(qc);
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["missions"] });
      }
    },
  });
}

export function useDeleteMission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const userId = await getCurrentUserId();
      const applyLocalRemoval = () => {
        qc.setQueryData<MissionRow[]>(["missions"], (old) => old?.filter((m) => m.id !== id));
        qc.setQueryData<MissionCompletionRow[]>(["mission-completions"], (old) =>
          old?.filter((c) => c.mission_id !== id),
        );
      };
      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        deleteMissionOffline(userId, id);
        applyLocalRemoval();
      };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        runOffline();
        return;
      }
      try {
        const { error } = await supabase.from("missions").delete().eq("id", id);
        if (error) throw error;
        applyLocalRemoval();
        if (userId) {
          const nextMis = qc.getQueryData<MissionRow[]>(["missions"]);
          const nextComp = qc.getQueryData<MissionCompletionRow[]>(["mission-completions"]);
          if (nextMis) saveOfflineMissions(userId, nextMis);
          if (nextComp) saveOfflineMissionCompletions(userId, nextComp);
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
      syncRemindersFromCache(qc);
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["missions"] });
        void qc.invalidateQueries({ queryKey: ["mission-completions"] });
      }
    },
  });
}

export function useToggleMissionCompletion() {
  const qc = useQueryClient();
  const [isPending, setIsPending] = useState(false);

  const mutateAsync = async ({
    mission,
    date,
    currentlyCompleted,
  }: {
    mission: MissionRow;
    date: string;
    currentlyCompleted: boolean;
  }) => {
    setIsPending(true);
    const nextCompleted = !currentlyCompleted;
    const scheduleType = normalizeScheduleType(mission);
    const isSingle = scheduleType === "single";
    const userId = await getCurrentUserId();

    if (nextCompleted) {
      playCompletionSound();
    }

    if (isSingle) {
      await qc.cancelQueries({ queryKey: ["missions"] });
      const prev = qc.getQueryData<MissionRow[]>(["missions"]);
      const completedAt = nextCompleted ? new Date().toISOString() : null;
      const updated = prev?.map((m) =>
        m.id === mission.id
          ? { ...m, is_completed: nextCompleted, completed_at: completedAt }
          : m,
      );
      qc.setQueryData<MissionRow[]>(["missions"], updated);
      if (userId && updated) saveOfflineMissions(userId, updated);
      syncRemindersFromCache(qc);

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (userId) toggleMissionSingleOffline(userId, mission.id, nextCompleted, completedAt);
        setIsPending(false);
        return;
      }

      try {
        const { error } = await supabase
          .from("missions")
          .update({ is_completed: nextCompleted, completed_at: completedAt })
          .eq("id", mission.id);
        if (error) throw error;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          toggleMissionSingleOffline(userId, mission.id, nextCompleted, completedAt);
          return;
        }
        if (prev) {
          qc.setQueryData(["missions"], prev);
          if (userId) saveOfflineMissions(userId, prev);
          syncRemindersFromCache(qc);
        }
        throw error;
      } finally {
        setIsPending(false);
      }
      return;
    }

    await qc.cancelQueries({ queryKey: ["mission-completions"] });
    const prevComp = qc.getQueryData<MissionCompletionRow[]>(["mission-completions"]);
    const filtered = (prevComp ?? []).filter(
      (c) => !(c.mission_id === mission.id && c.occurrence_date === date),
    );
    const optimisticComp: MissionCompletionRow[] = nextCompleted
      ? [
          {
            id: `temp-${mission.id}-${date}`,
            user_id: userId ?? "",
            mission_id: mission.id,
            occurrence_date: date,
            completed_at: new Date().toISOString(),
          },
          ...filtered,
        ]
      : filtered;

    qc.setQueryData<MissionCompletionRow[]>(["mission-completions"], optimisticComp);
    if (userId) saveOfflineMissionCompletions(userId, optimisticComp);
    syncRemindersFromCache(qc);

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (userId) toggleMissionOccurrenceOffline(userId, mission.id, date, nextCompleted);
      setIsPending(false);
      return;
    }

    try {
      if (nextCompleted) {
        const { data, error } = await supabase
          .from("mission_completions")
          .insert({ mission_id: mission.id, occurrence_date: date })
          .select("*")
          .single();
        if (error && error.code !== "23505") throw error;
        if (data) {
          const realRow = data as MissionCompletionRow;
          qc.setQueryData<MissionCompletionRow[]>(["mission-completions"], (curr) => {
            const withoutTemp = (curr ?? []).filter(
              (c) => !(c.mission_id === mission.id && c.occurrence_date === date),
            );
            return [realRow, ...withoutTemp];
          });
          if (userId) {
            const nextList = qc.getQueryData<MissionCompletionRow[]>(["mission-completions"]);
            if (nextList) saveOfflineMissionCompletions(userId, nextList);
          }
        }
      } else {
        const { error } = await supabase
          .from("mission_completions")
          .delete()
          .eq("mission_id", mission.id)
          .eq("occurrence_date", date);
        if (error) throw error;
      }
    } catch (error) {
      if (userId && isOfflineOrNetworkError(error)) {
        toggleMissionOccurrenceOffline(userId, mission.id, date, nextCompleted);
        return;
      }
      if (prevComp) {
        qc.setQueryData(["mission-completions"], prevComp);
        if (userId) saveOfflineMissionCompletions(userId, prevComp);
        syncRemindersFromCache(qc);
      }
      throw error;
    } finally {
      setIsPending(false);
    }
  };

  return { mutateAsync, isPending };
}