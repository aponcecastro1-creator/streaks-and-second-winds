import { describe, expect, it } from "vitest";
import { addDays } from "./habit-engine";
import { computeBadges, type ProgressiveBadge } from "./badges-engine";

const days = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDays(start, i));
const get = (s: ReturnType<typeof computeBadges>, id: string) => s.badges.find((b) => b.id === id)!;

describe("computeBadges", () => {
  it("no hay cuchara sube de rango con la mejor racha", () => {
    const start = "2026-01-01";
    const s = computeBadges([{ startDate: start, goalDays: 66, checkDates: days(start, 21) }], addDays(start, 21));
    const b = get(s, "spoon") as ProgressiveBadge;
    expect(b.tier).toBe("silver");
    expect(b.next).toBe(45);
  });

  it("sin marcas no hay insignias", () => {
    const s = computeBadges([{ startDate: "2026-01-01", goalDays: 10, checkDates: [] }], "2026-01-05");
    expect(s.unlocked).toBe(0);
  });

  it("esquivando balas y glitch se acumulan por hábito", () => {
    const start = "2026-01-01";
    const perfect = { startDate: start, goalDays: 3, checkDates: days(start, 3) };
    const comeback = { startDate: start, goalDays: 3, checkDates: days(addDays(start, 2), 3) };
    const s = computeBadges([perfect, perfect, comeback], addDays(start, 6));
    expect(get(s, "bullet")).toMatchObject({ count: 2 });
    expect(get(s, "glitch")).toMatchObject({ count: 1 });
    expect(s.medals.onyx).toBe(2);
  });
});
