import { describe, expect, it } from "vitest";
import {
  applyHabitOrder,
  filterHabits,
  mergeVisibleHabitOrder,
  moveHabitId,
  resolveDragTargetIndex,
  sortHabitsForToday,
} from "./habit-list";

describe("habit list ordering", () => {
  const habitsByPriority = [
    { id: "sleep", priority: "vital" },
    { id: "meditate", priority: "enfoque" },
    { id: "legacy", priority: undefined },
    { id: "english", priority: "crecimiento" },
  ];

  it("shows every habit in the all filter", () => {
    expect(filterHabits(habitsByPriority, "all", (h) => h.priority)).toEqual(habitsByPriority);
  });

  it("filters by vital and crecimiento priorities", () => {
    expect(
      filterHabits(habitsByPriority, "vital", (h) => h.priority).map((h) => h.id),
    ).toEqual(["sleep"]);
    expect(
      filterHabits(habitsByPriority, "crecimiento", (h) => h.priority).map((h) => h.id),
    ).toEqual(["english"]);
  });

  it("treats missing priority as enfoque in the enfoque filter", () => {
    expect(
      filterHabits(habitsByPriority, "enfoque", (h) => h.priority).map((h) => h.id),
    ).toEqual(["meditate", "legacy"]);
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

  it("applies saved manual order and appends new habits at the end", () => {
    const habits = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    const ordered = applyHabitOrder(habits, ["c", "a", "deleted-id"]);
    expect(ordered.map((h) => h.id)).toEqual(["c", "a", "b", "d"]);
  });

  it("moves a dragged habit to the requested index and merges filtered sublists", () => {
    expect(moveHabitId(["a", "b", "c"], "a", 2)).toEqual(["b", "c", "a"]);
    expect(mergeVisibleHabitOrder(["a", "b", "c", "d"], ["c", "a", "d"])).toEqual([
      "c",
      "b",
      "a",
      "d",
    ]);
  });

  it("resolves target drop index cleanly without height-difference oscillation", () => {
    const oneColBefore = [
      { left: 0, right: 300, top: 0, bottom: 100 },
      { left: 0, right: 300, top: 116, bottom: 316 },
    ];
    expect(resolveDragTargetIndex(oneColBefore, 0, 150, 220)).toBe(1);

    const oneColAfter = [
      { left: 0, right: 300, top: 0, bottom: 200 },
      { left: 0, right: 300, top: 216, bottom: 316 },
    ];
    expect(resolveDragTargetIndex(oneColAfter, 1, 150, 220)).toBe(1);

    const twoCol = [
      { left: 0, right: 200, top: 0, bottom: 100 },
      { left: 216, right: 416, top: 0, bottom: 100 },
      { left: 0, right: 200, top: 116, bottom: 216 },
      { left: 216, right: 416, top: 116, bottom: 216 },
    ];
    expect(resolveDragTargetIndex(twoCol, 0, 350, 50)).toBe(1);
    expect(resolveDragTargetIndex(twoCol, 0, 350, 180)).toBe(3);
    expect(resolveDragTargetIndex(twoCol, 3, 90, 166)).toBe(2);
    expect(resolveDragTargetIndex(twoCol, 3, 90, 40)).toBe(0);
  });
});
