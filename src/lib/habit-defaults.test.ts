import { describe, expect, it } from "vitest";
import {
  DEFAULT_GOAL_DAYS,
  GOAL_PRESETS,
  MAX_GOAL_DAYS,
  MIN_GOAL_DAYS,
} from "./habit-defaults";

describe("habit form defaults", () => {
  it("defaults a new habit to 66 days", () => {
    expect(DEFAULT_GOAL_DAYS).toBe(66);
  });

  it("offers the default among the preset options", () => {
    expect(GOAL_PRESETS).toContain(DEFAULT_GOAL_DAYS);
  });

  it("keeps the default inside the allowed range", () => {
    expect(DEFAULT_GOAL_DAYS).toBeGreaterThanOrEqual(MIN_GOAL_DAYS);
    expect(DEFAULT_GOAL_DAYS).toBeLessThanOrEqual(MAX_GOAL_DAYS);
  });
});
