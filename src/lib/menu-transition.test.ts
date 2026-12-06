import { describe, expect, it } from "vitest";
import { menuTransition } from "./menu-transition";

describe("main menu transitions", () => {
  it("moves forward from habits to badges", () => {
    expect(menuTransition("/habitos/", "/insignias")).toEqual({ types: ["menu-forward"] });
  });
  it("moves backward from badges to habits", () => {
    expect(menuTransition("/insignias", "/habitos/")).toEqual({ types: ["menu-backward"] });
  });
  it("does not animate details, authentication or the current menu", () => {
    expect(menuTransition("/habitos/example", "/insignias")).toBe(false);
    expect(menuTransition("/habitos", "/habitos/example")).toBe(false);
    expect(menuTransition("/auth", "/habitos")).toBe(false);
    expect(menuTransition("/habitos", "/habitos")).toBe(false);
  });
});