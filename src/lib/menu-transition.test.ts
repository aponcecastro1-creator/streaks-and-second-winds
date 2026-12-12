import { describe, expect, it } from "vitest";
import { menuTransition } from "./menu-transition";

describe("main menu transitions", () => {
  it("moves forward across habits, time, calendar, and missions", () => {
    expect(menuTransition("/habitos/", "/tiempo")).toEqual({ types: ["menu-forward"] });
    expect(menuTransition("/tiempo", "/calendario")).toEqual({ types: ["menu-forward"] });
    expect(menuTransition("/habitos/", "/misiones")).toEqual({ types: ["menu-forward"] });
  });

  it("moves backward across missions, calendar, time, and habits", () => {
    expect(menuTransition("/misiones", "/calendario/")).toEqual({ types: ["menu-backward"] });
    expect(menuTransition("/calendario", "/tiempo/")).toEqual({ types: ["menu-backward"] });
    expect(menuTransition("/misiones", "/habitos/")).toEqual({ types: ["menu-backward"] });
  });

  it("does not animate details, authentication or the current menu", () => {
    expect(menuTransition("/habitos/example", "/misiones")).toBe(false);
    expect(menuTransition("/habitos", "/habitos/example")).toBe(false);
    expect(menuTransition("/auth", "/habitos")).toBe(false);
    expect(menuTransition("/tiempo", "/tiempo")).toBe(false);
  });
});