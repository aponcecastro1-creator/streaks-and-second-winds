import { describe, expect, it } from "vitest";
import { filterHabits, sortHabitsForToday } from "./habit-list";

describe("habit list ordering", () => {
  const habitsByPhase = [
    { id: "summit", established: true },
    { id: "building", established: false },
    { id: "regressing", established: false },
  ];

  it("shows every habit in the all filter", () => {
    expect(filterHabits(habitsByPhase, "all", (h) => h.established)).toEqual(habitsByPhase);
  });

  it("shows only current best-self habits in the established filter", () => {
    expect(filterHabits(habitsByPhase, "established", (h) => h.established).map((h) => h.id)).toEqual(["summit"]);
  });

  it("includes building and regressing habits in the on-the-way filter", () => {
    expect(filterHabits(habitsByPhase, "building", (h) => h.established).map((h) => h.id)).toEqual(["building", "regressing"]);
  });

  it("puts habits not checked today first and checked habits last", () => {
    const habits = [
      { id: "done-a", checked: true },
      { id: "pending-a", checked: false },
      { id: "done-b", checked: true },
      { id: "pending-b", checked: false },
    ];

    const ordered = sortHabitsForToday(habits, (habit) => habit.checked);

    expect(ordered.map((habit) => habit.id)).toEqual([
      "pending-a",
      "pending-b",
      "done-a",
      "done-b",
    ]);
    expect(habits.map((habit) => habit.id)).toEqual(["done-a", "pending-a", "done-b", "pending-b"]);
  });
});
