import Dexie, { type Table } from "dexie";
import type { HabitFormValues, HabitWithChecks } from "./habits-api";

export type OutboxPayload =
  | {
      type: "insert-habit";
      habit: HabitFormValues & { id: string; start_date: string; user_id?: string };
    }
  | { type: "update-habit"; habitId: string; values: HabitFormValues }
  | { type: "delete-habit"; habitId: string }
  | { type: "set-check"; habitId: string; date: string; checked: boolean };

export type OutboxOp = OutboxPayload & {
  id?: number;
  createdAt: string;
  retries?: number;
};

class BalanceDB extends Dexie {
  habits!: Table<HabitWithChecks, string>;
  outbox!: Table<OutboxOp, number>;

  constructor() {
    super("balance-local");
    this.version(1).stores({
      habits: "id, created_at",
    });
    this.version(2).stores({
      habits: "id, created_at",
      outbox: "++id, createdAt",
    });
  }
}

export const localDb = new BalanceDB();

export async function clearLocalData() {
  await localDb.transaction("rw", localDb.habits, localDb.outbox, async () => {
    await localDb.habits.clear();
    await localDb.outbox.clear();
  });
}