import { describe, expect, it } from "vitest";
import { menuSwipeDestination } from "./menu-swipe";

describe("menu swipe", () => {
  it("opens Mis Insignias when swiping left from Mis hábitos", () => {
    expect(menuSwipeDestination("/habitos", -100, 5)).toBe("/insignias");
  });
  it("opens Mis hábitos when swiping right from Mis Insignias", () => {
    expect(menuSwipeDestination("/insignias", 100, 5)).toBe("/habitos");
  });
  it("ignores vertical scrolling and small movements", () => {
    expect(menuSwipeDestination("/habitos", -100, 150)).toBeNull();
    expect(menuSwipeDestination("/habitos", -30, 0)).toBeNull();
  });
  it("does not wrap menus or swipe away from habit details", () => {
    expect(menuSwipeDestination("/habitos", 100, 0)).toBeNull();
    expect(menuSwipeDestination("/insignias", -100, 0)).toBeNull();
    expect(menuSwipeDestination("/habitos/example", -100, 0)).toBeNull();
  });
});