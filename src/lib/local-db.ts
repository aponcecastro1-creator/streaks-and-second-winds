import Dexie, { type Table } from "dexie";
import type { HabitWithChecks } from "./habits-api";

class BalanceDB extends Dexie {
  habits!: Table<HabitWithChecks, string>;

  constructor() {
    super("balance-local");
    this.version(1).stores({
      habits: "id, created_at",
    });
  }
}

export const localDb = new BalanceDB();