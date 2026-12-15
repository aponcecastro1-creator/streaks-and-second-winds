import { describe, expect, it } from "vitest";
import { addDays } from "./habit-engine";
import { computeBadges, type EpicBadge, type ProgressiveBadge } from "./badges-engine";

const days = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDays(start, i));
const get = (s: ReturnType<typeof computeBadges>, id: string) => s.badges.find((b) => b.id === id)!;

describe("computeBadges", () => {
  it("no hay cuchara sube de rango con la mejor racha", () => {
    const start = "2026-01-01";
    const s = computeBadges(
      [{ startDate: start, goalDays: 66, checkDates: days(start, 21) }],
      addDays(start, 21),
    );
    const b = get(s, "spoon") as ProgressiveBadge;
    expect(b.tier).toBe("silver");
    expect(b.next).toBe(45);
  });

  it("sin marcas no hay insignias", () => {
    const s = computeBadges(
      [{ startDate: "2026-01-01", goalDays: 10, checkDates: [] }],
      "2026-01-05",
    );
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

  it("modo centinela e inmersion profunda reinician su barra diaria al cambiar de día", () => {
    const day1SessionA = new Date(2026, 0, 10, 10, 0, 0).toISOString();
    const day1SessionB = new Date(2026, 0, 10, 18, 0, 0).toISOString();
    const day2SessionA = new Date(2026, 0, 11, 9, 0, 0).toISOString();
    const day2SessionB = new Date(2026, 0, 11, 17, 0, 0).toISOString();

    const day1Sessions = [
      { habitId: null, durationSeconds: 40 * 60, completedAt: day1SessionA },
      { habitId: null, durationSeconds: 35 * 60, completedAt: day1SessionB },
    ];

    const sDay1 = computeBadges([], "2026-01-10", day1Sessions);
    expect((get(sDay1, "zenith") as EpicBadge).progress?.value).toBe(75);
    expect((get(sDay1, "deepdive") as EpicBadge).progress?.value).toBe(40);

    const sDay2Empty = computeBadges([], "2026-01-11", day1Sessions);
    expect((get(sDay2Empty, "zenith") as EpicBadge).count).toBe(0);
    expect((get(sDay2Empty, "zenith") as EpicBadge).progress?.value).toBe(0);
    expect((get(sDay2Empty, "deepdive") as EpicBadge).count).toBe(0);
    expect((get(sDay2Empty, "deepdive") as EpicBadge).progress?.value).toBe(0);

    const day2Sessions = [
      ...day1Sessions,
      { habitId: null, durationSeconds: 50 * 60, completedAt: day2SessionA },
      { habitId: null, durationSeconds: 70 * 60, completedAt: day2SessionB },
    ];
    const sDay2Done = computeBadges([], "2026-01-11", day2Sessions);
    expect((get(sDay2Done, "zenith") as EpicBadge).count).toBe(1);
    expect((get(sDay2Done, "deepdive") as EpicBadge).count).toBe(2); // <- Línea 60: cambiar 1 por 2

    const sDay3Reset = computeBadges([], "2026-01-12", day2Sessions);
    expect((get(sDay3Reset, "zenith") as EpicBadge).count).toBe(1);
    expect((get(sDay3Reset, "zenith") as EpicBadge).progress?.value).toBe(0);
    expect((get(sDay3Reset, "deepdive") as EpicBadge).count).toBe(2); // <- Línea 65: cambiar 1 por 2
    expect((get(sDay3Reset, "deepdive") as EpicBadge).progress?.value).toBe(0);
  });

  it("maestro del constructo solo cuenta hábitos positivos marcados el mismo día y reinicia su progreso diario", () => {
    const day1 = "2026-01-01";
    const day2 = addDays(day1, 1);
    const day3 = addDays(day1, 2);
    const day4 = addDays(day1, 3);

    const habitA = { startDate: day1, goalDays: 10, checkDates: [day1] };
    const habitB = { startDate: day2, goalDays: 10, checkDates: [day2] };

    const onDay2 = computeBadges([habitA, habitB], day2);
    const constructDay2 = get(onDay2, "construct") as ProgressiveBadge;
    expect(constructDay2.tier).toBeNull();
    expect(constructDay2.value).toBe(1);
    expect(constructDay2.dailyValue).toBe(1);

    // Al día siguiente sin marcar nada, el progreso diario vuelve a 0
    const onDay3Empty = computeBadges([habitA, habitB], day3);
    const constructDay3Empty = get(onDay3Empty, "construct") as ProgressiveBadge;
    expect(constructDay3Empty.tier).toBeNull();
    expect(constructDay3Empty.value).toBe(1);
    expect(constructDay3Empty.dailyValue).toBe(0);

    // Al marcar ambos hábitos positivos en el mismo día, sube a Bronce
    const onDay3Both = computeBadges(
      [
        { startDate: day1, goalDays: 10, checkDates: [day1, day3] },
        { startDate: day2, goalDays: 10, checkDates: [day2, day3] },
      ],
      day3,
    );
    const constructDay3Both = get(onDay3Both, "construct") as ProgressiveBadge;
    expect(constructDay3Both.tier).toBe("bronze");
    expect(constructDay3Both.value).toBe(2);
    expect(constructDay3Both.dailyValue).toBe(2);

    // En un nuevo día sin marcas conserva Bronce ganado pero reinicia la barra diaria
    const onDay4Reset = computeBadges(
      [
        { startDate: day1, goalDays: 10, checkDates: [day1, day3] },
        { startDate: day2, goalDays: 10, checkDates: [day2, day3] },
      ],
      day4,
    );
    const constructDay4Reset = get(onDay4Reset, "construct") as ProgressiveBadge;
    expect(constructDay4Reset.tier).toBe("bronze");
    expect(constructDay4Reset.value).toBe(2);
    expect(constructDay4Reset.dailyValue).toBe(0);
  });
});
