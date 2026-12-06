import { describe, expect, it } from "vitest";
import { HABIT_ICONS } from "./habit-icons";

describe("habit icon catalog", () => {
  it("includes the common habit categories requested for the picker", () => {
    expect(Object.keys(HABIT_ICONS)).toEqual(
      expect.arrayContaining([
        "book",
        "water",
        "dumbbell",
        "meditation",
        "bed",
        "code",
        "study",
        "food",
        "footprints",
        "run",
        "screen-off",
        "savings",
      ]),
    );
  });

  it("gives every choice an icon and a visible Spanish label", () => {
    for (const choice of Object.values(HABIT_ICONS)) {
      expect(choice.icon).toBeTruthy();
      expect(choice.label.trim().length).toBeGreaterThan(0);
    }
  });
});
