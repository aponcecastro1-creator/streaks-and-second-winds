import { describe, expect, it } from "vitest";
import { sortHabitsForToday } from "./habit-list";

describe("habit list ordering", () => {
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
