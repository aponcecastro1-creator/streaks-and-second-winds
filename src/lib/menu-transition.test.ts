import { describe, expect, it } from "vitest";
import { menuTransition } from "./menu-transition";

describe("main menu transitions", () => {
  it("moves forward across habits, time, and badges", () => {
    expect(menuTransition("/habitos/", "/tiempo")).toEqual({ types: ["menu-forward"] });
    expect(menuTransition("/tiempo", "/insignias")).toEqual({ types: ["menu-forward"] });
    expect(menuTransition("/habitos/", "/insignias")).toEqual({ types: ["menu-forward"] });
  });

  it("moves backward across badges, time, and habits", () => {
    expect(menuTransition("/insignias", "/tiempo/")).toEqual({ types: ["menu-backward"] });
    expect(menuTransition("/tiempo", "/habitos/")).toEqual({ types: ["menu-backward"] });
    expect(menuTransition("/insignias", "/habitos/")).toEqual({ types: ["menu-backward"] });
  });

  it("does not animate details, authentication or the current menu", () => {
    expect(menuTransition("/habitos/example", "/insignias")).toBe(false);
    expect(menuTransition("/habitos", "/habitos/example")).toBe(false);
    expect(menuTransition("/auth", "/habitos")).toBe(false);
    expect(menuTransition("/tiempo", "/tiempo")).toBe(false);
  });
});
