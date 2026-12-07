import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { localDb, type OutboxOp } from "./local-db";
import type { HabitWithChecks } from "./habits-api";

let running: Promise<void> | null = null;

export function syncPending(): Promise<void> {
  if (!running) {
    running = runSync().finally(() => {
      running = null;
    });
  }
  return running;
}

async function runSync(): Promise<void> {
  if (!navigator.onLine) return;
  for (;;) {
    const op = await localDb.outbox.orderBy("id").first();
    if (!op) break;
    const error = await applyOp(op);
    if (error) return; // se reintenta en la siguiente sincronización
    await localDb.outbox.delete(op.id!);
  }
  await pullFromServer();
}

async function applyOp(op: OutboxOp): Promise<{ code?: string } | null> {
  switch (op.type) {
    case "insert-habit": {
      const { error } = await supabase.from("habits").insert(op.habit);
      if (error && error.code !== "23505") return error;
      return null;
    }
    case "update-habit": {
      const { error } = await supabase
        .from("habits")
        .update(op.values)
        .eq("id", op.habitId);
      return error ?? null;
    }
    case "delete-habit": {
      const { error } = await supabase.from("habits").delete().eq("id", op.habitId);
      return error ?? null;
    }
    case "set-check": {
      if (op.checked) {
        const { error } = await supabase
          .from("habit_checks")
          .insert({ habit_id: op.habitId, check_date: op.date });
        if (error && error.code !== "23505") return error;
        return null;
      }
      const { error } = await supabase
        .from("habit_checks")
        .delete()
        .eq("habit_id", op.habitId)
        .eq("check_date", op.date);
      return error ?? null;
    }
  }
}

export async function pullFromServer(): Promise<void> {
  if ((await localDb.outbox.count()) > 0) return;
  const { data, error } = await supabase
    .from("habits")
    .select("*, habit_checks(check_date)")
    .order("created_at", { ascending: true });
  if (error || !data) return;
  await localDb.transaction("rw", localDb.habits, async () => {
    await localDb.habits.clear();
    await localDb.habits.bulkPut(data as HabitWithChecks[]);
  });
}

export function startSync(queryClient: QueryClient): () => void {
  const refresh = async () => {
    await syncPending();
    await queryClient.invalidateQueries({ queryKey: ["habits"] });
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") void refresh();
  };
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", onVisible);
  void refresh();
  return () => {
    window.removeEventListener("online", refresh);
    document.removeEventListener("visibilitychange", onVisible);
  };
}