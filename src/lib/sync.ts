import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { localDb, type OutboxOp } from "./local-db";
import type { HabitWithChecks } from "./habits-api";

const MAX_RETRIES = 5;
const SESSION_TIMEOUT_MS = 1500;
let running: Promise<void> | null = null;

export function syncPending(): Promise<void> {
  if (!running) {
    running = runSync().finally(() => {
      running = null;
    });
  }
  return running;
}

function isOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

export async function getSessionFast(timeoutMs = SESSION_TIMEOUT_MS) {
  try {
    return await Promise.race([
      supabase.auth.getSession(),
      new Promise<{ data: { session: null } }>((resolve) =>
        setTimeout(() => resolve({ data: { session: null } }), timeoutMs),
      ),
    ]);
  } catch {
    return { data: { session: null } };
  }
}

async function runSync(): Promise<void> {
  if (!isOnline()) return;

  const { data: sessionData } = await getSessionFast();
  if (!sessionData.session) return;

  const ops = await localDb.outbox.orderBy("id").toArray();
  for (const op of ops) {
    if (!isOnline()) return;
    if (op.id == null) continue;

    const error = await applyOp(op, sessionData.session.user.id);
    if (!error) {
      await localDb.outbox.delete(op.id);
      continue;
    }

    const retries = (op.retries ?? 0) + 1;
    if (retries >= MAX_RETRIES) {
      console.warn("[Sync] Dropping operation after max retries:", op, error);
      await localDb.outbox.delete(op.id);
    } else {
      await localDb.outbox.update(op.id, { retries });
    }
  }

  if ((await localDb.outbox.count()) === 0 && isOnline()) {
    await pullFromServer();
  }
}

async function applyOp(
  op: OutboxOp,
  userId: string,
): Promise<{ code?: string; message?: string } | null> {
  switch (op.type) {
    case "insert-habit": {
      const payload = {
        ...op.habit,
        user_id: op.habit.user_id || userId,
      };
      const { error } = await supabase.from("habits").insert(payload);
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
  if (!isOnline()) return;
  if ((await localDb.outbox.count()) > 0) return;

  const { data: sessionData } = await getSessionFast();
  if (!sessionData.session) return;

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
    await syncPending().catch(() => {});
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