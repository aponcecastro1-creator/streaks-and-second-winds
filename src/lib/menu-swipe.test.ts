import { describe, expect, it } from "vitest";
import { menuSwipeDestination } from "./menu-swipe";

describe("menu swipe", () => {
  it("moves forward across Hábitos, Tiempo and Insignias when swiping left", () => {
    expect(menuSwipeDestination("/habitos", -100, 5)).toBe("/tiempo");
    expect(menuSwipeDestination("/tiempo", -100, 5)).toBe("/insignias");
  });

  it("moves backward across Insignias, Tiempo and Hábitos when swiping right", () => {
    expect(menuSwipeDestination("/insignias", 100, 5)).toBe("/tiempo");
    expect(menuSwipeDestination("/tiempo", 100, 5)).toBe("/habitos");
  });

  it("ignores vertical scrolling and small movements", () => {
    expect(menuSwipeDestination("/habitos", -100, 150)).toBeNull();
    expect(menuSwipeDestination("/habitos", -30, 0)).toBeNull();
  });

  it("does not wrap menus or swipe away from secondary routes", () => {
    expect(menuSwipeDestination("/habitos", 100, 0)).toBeNull();
    expect(menuSwipeDestination("/insignias", -100, 0)).toBeNull();
    expect(menuSwipeDestination("/habitos/example", -100, 0)).toBeNull();
  });
});
