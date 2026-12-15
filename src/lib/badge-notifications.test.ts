import { describe, expect, it } from "vitest";
import { buildBadgeSnapshot, diffBadgeSnapshots } from "./badge-notifications";
import type { Badge } from "./badges-engine";

const sampleBadges = (spoonTier: "bronze" | "silver" | null, redpillCount: number): Badge[] => [
  {
    kind: "progressive",
    category: "habits",
    id: "spoon",
    name: "No hay cuchara",
    lore: "Lore",
    criterion: "Racha",
    unit: "días",
    thresholds: [7, 21, 45, 66],
    value: spoonTier === "silver" ? 21 : spoonTier === "bronze" ? 7 : 0,
    tier: spoonTier,
    next: spoonTier === "silver" ? 45 : spoonTier === "bronze" ? 21 : 7,
  },
  {
    kind: "epic",
    category: "habits",
    id: "redpill",
    name: "La Píldora Roja",
    lore: "Lore",
    criterion: "Marca tu primer hábito",
    tier: "bronze",
    count: redpillCount,
  },
];

describe("badge notifications", () => {
  it("detects new unlocks and rank evolutions", () => {
    const initial = buildBadgeSnapshot(sampleBadges(null, 0));
    const unlocked = diffBadgeSnapshots(initial, sampleBadges("bronze", 1));
    expect(unlocked.notices.map((n) => ({ id: n.id, event: n.event, tier: n.tier }))).toEqual([
      { id: "spoon", event: "unlocked", tier: "bronze" },
      { id: "redpill", event: "unlocked", tier: "bronze" },
    ]);

    const evolved = diffBadgeSnapshots(unlocked.nextSnapshot, sampleBadges("silver", 1));
    expect(evolved.notices).toEqual([
      {
        id: "spoon",
        name: "No hay cuchara",
        tier: "silver",
        kind: "progressive",
        event: "evolved",
      },
    ]);
  });

  it("re-notifies when a badge is lost and earned again", () => {
    const initial = buildBadgeSnapshot(sampleBadges("bronze", 1));
    const dropped = diffBadgeSnapshots(initial, sampleBadges(null, 0));
    expect(dropped.changed).toBe(true);
    expect(dropped.notices).toHaveLength(0);

    const restored = diffBadgeSnapshots(dropped.nextSnapshot, sampleBadges("bronze", 1));
    expect(restored.notices).toHaveLength(2);
  });
});
