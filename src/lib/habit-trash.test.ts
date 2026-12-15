import { describe, expect, it } from "vitest";
import { addEntryToTrashList, removeEntryFromTrashList } from "./habit-trash";
import type { HabitWithChecks } from "./habits-api";

const sampleHabit = (id: string): HabitWithChecks => ({
  id,
  user_id: "user-1",
  name: "Leer",
  identity_label: "Lector constante",
  counterpart_label: "Distraído",
  goal_days: 64,
  icon: "book",
  consequences: "Estancarme",
  start_date: "2026-10-01",
  created_at: "2026-10-01T10:00:00.000Z",
  habit_checks: [{ check_date: "2026-10-01" }, { check_date: "2026-10-02" }],
});

describe("habit trash", () => {
  it("preserves habit details and check history when deleted", () => {
    const habit = sampleHabit("h-1");
    const list = addEntryToTrashList([], habit, "2026-12-12T12:00:00.000Z");

    expect(list).toHaveLength(1);
    expect(list[0]!.habit.start_date).toBe("2026-10-01");
    expect(list[0]!.habit.habit_checks).toHaveLength(2);
  });

  it("removes restored entries by trashId", () => {
    const list = addEntryToTrashList([], sampleHabit("h-1"));
    const next = removeEntryFromTrashList(list, list[0]!.trashId);
    expect(next).toHaveLength(0);
  });
});
