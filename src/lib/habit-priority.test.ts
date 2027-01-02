import { describe, expect, it } from "vitest";
import {
  DEFAULT_HABIT_PRIORITY,
  countHabitsByPriority,
  getHabitPriorityMeta,
  normalizeHabitPriority,
} from "./habit-priority";

describe("habit priority helpers", () => {
  it("normalizes missing or unknown priorities to enfoque", () => {
    expect(normalizeHabitPriority(undefined)).toBe(DEFAULT_HABIT_PRIORITY);
    expect(normalizeHabitPriority(null)).toBe("enfoque");
    expect(normalizeHabitPriority("")).toBe("enfoque");
    expect(normalizeHabitPriority("urgente")).toBe("enfoque");
    expect(normalizeHabitPriority("vital")).toBe("vital");
    expect(normalizeHabitPriority("crecimiento")).toBe("crecimiento");
  });

  it("returns metadata for each priority", () => {
    expect(getHabitPriorityMeta("vital").label).toBe("Vital");
    expect(getHabitPriorityMeta("enfoque").shortLabel).toBe("E");
    expect(getHabitPriorityMeta("crecimiento").label).toBe("Crecimiento");
  });

  it("counts habits grouped by normalized priority", () => {
    const counts = countHabitsByPriority([
      { priority: "vital" },
      { priority: undefined },
      { priority: "enfoque" },
      { priority: "crecimiento" },
      { priority: "vital" },
    ]);
    expect(counts).toEqual({
      vital: 2,
      enfoque: 2,
      crecimiento: 1,
    });
  });
});