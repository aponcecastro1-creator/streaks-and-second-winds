import { describe, expect, it } from "vitest";
import { computeBadges } from "./badges-engine";
import { inspectBadge } from "./badge-inspector";

function neural(habitCount: number) {
  const badge = computeBadges(
    Array.from({ length: habitCount }, () => ({
      startDate: "2026-12-06",
      goalDays: 66,
      checkDates: [],
    })),
    "2026-12-06",
  ).badges.find((b) => b.id === "download");
  if (!badge) throw new Error("Missing neural badge");
  return badge;
}

describe("individual badge inspector", () => {
  it("defaults to the highest earned rank", () => {
    expect(inspectBadge(neural(4))).toMatchObject({ tier: "silver", unlocked: true });
  });
  it("reveals an earned lower rank without losing the higher rank", () => {
    const badge = neural(4);
    expect(inspectBadge(badge, "bronze")).toMatchObject({ tier: "bronze", unlocked: true });
    expect(badge.tier).toBe("silver");
  });
  it("keeps unearned ranks mysterious when selected", () => {
    expect(inspectBadge(neural(4), "onyx")).toMatchObject({
      tier: "onyx",
      unlocked: false,
      remaining: 8,
      lore: null,
    });
  });
  it("starts with a locked bronze silhouette before the first unlock", () => {
    expect(inspectBadge(neural(0))).toMatchObject({ tier: "bronze", unlocked: false, lore: null });
  });
  it("keeps epic badges at their fixed rank", () => {
    const badge = computeBadges([], "2026-12-06").badges.find((b) => b.id === "bullet");
    if (!badge) throw new Error("Missing epic badge");
    expect(inspectBadge(badge, "bronze")).toMatchObject({
      tier: "onyx",
      unlocked: false,
      lore: null,
    });
  });
});
