import { describe, expect, it } from "vitest";
import {
  addDays,
  computeHabitState,
  getHabitRiskInfo,
  getPhase,
  projectFutures,
} from "./habit-engine";

const start = "2026-01-01";

describe("habit engine", () => {
  const masteryChecks = Array.from({ length: 69 }, (_, i) => addDays(start, i));

  it("counts the day reaching +66 as the first day in the summit", () => {
    const s = computeHabitState({
      startDate: start,
      goalDays: 66,
      checkDates: masteryChecks,
      today: addDays(start, 65),
    });
    expect(s.value).toBe(66);
    expect(s.masteryDays).toBe(1);
  });

  it("continues counting checked days at the cap without increasing the balance", () => {
    const s = computeHabitState({
      startDate: start,
      goalDays: 66,
      checkDates: masteryChecks,
      today: addDays(start, 68),
    });
    expect(s.value).toBe(66);
    expect(s.masteryDays).toBe(4);
  });

  it("does not count or reset a pending day at the summit", () => {
    const s = computeHabitState({
      startDate: start,
      goalDays: 66,
      checkDates: masteryChecks,
      today: addDays(start, 69),
    });
    expect(s.masteryDays).toBe(4);
    expect(s.phase.key).toBe("established");
  });

  it("resets mastery after an unmarked day ends and reduces the balance by one", () => {
    const s = computeHabitState({
      startDate: start,
      goalDays: 66,
      checkDates: masteryChecks,
      today: addDays(start, 70),
    });
    expect(s.value).toBe(65);
    expect(s.masteryDays).toBe(0);
    expect(s.phase.key).toBe("consolidating");
  });

  it("starts a new summit run when the best self is regained", () => {
    const s = computeHabitState({
      startDate: start,
      goalDays: 66,
      checkDates: [...masteryChecks, addDays(start, 70)],
      today: addDays(start, 70),
    });
    expect(s.value).toBe(66);
    expect(s.masteryDays).toBe(1);
  });

  it("removing today's mark restores the previous summit count", () => {
    const s = computeHabitState({
      startDate: start,
      goalDays: 66,
      checkDates: masteryChecks.slice(0, 68),
      today: addDays(start, 68),
    });
    expect(s.masteryDays).toBe(3);
    expect(s.checkedToday).toBe(false);
  });

  it("starts at the midpoint (0)", () => {
    const s = computeHabitState({ startDate: start, goalDays: 64, checkDates: [], today: start });
    expect(s.value).toBe(0);
    expect(s.phase.key).toBe("midpoint");
  });

  it("marking a day manually adds +1", () => {
    const s = computeHabitState({
      startDate: start,
      goalDays: 64,
      checkDates: ["2026-01-01", "2026-01-02", "2026-01-03"],
      today: "2026-01-03",
    });
    expect(s.value).toBe(3);
  });

  it("a past day without marking subtracts 1 automatically", () => {
    const s = computeHabitState({
      startDate: start,
      goalDays: 64,
      checkDates: ["2026-01-01", "2026-01-02"],
      today: "2026-01-05",
    });
    // +1 +1 -1 -1, today pending
    expect(s.value).toBe(0);
    expect(s.missedDays).toBe(2);
  });

  it("today unmarked is not penalized until the day ends", () => {
    const s = computeHabitState({
      startDate: start,
      goalDays: 64,
      checkDates: ["2026-01-01"],
      today: "2026-01-02",
    });
    expect(s.value).toBe(1);
    expect(s.points.at(-1)?.status).toBe("pending");
  });

  it("reaching the goal of 64 days establishes the habit and never exceeds it", () => {
    const dates = Array.from({ length: 70 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      return d.toISOString().slice(0, 10);
    });
    const s = computeHabitState({
      startDate: start,
      goalDays: 64,
      checkDates: dates,
      today: dates[69]!,
    });
    expect(s.value).toBe(64);
    expect(s.phase.key).toBe("established");
  });

  it("abandoning for goal days reaches the counterpart and stops there", () => {
    const s = computeHabitState({
      startDate: start,
      goalDays: 10,
      checkDates: [],
      today: "2026-01-20",
    });
    expect(s.value).toBe(-10);
    expect(s.phase.key).toBe("lost");
  });

  it("projects days to midpoint and counterpart if abandoned", () => {
    const s = computeHabitState({
      startDate: start,
      goalDays: 64,
      checkDates: ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05"],
      today: "2026-01-05",
    });
    expect(s.daysToMidpointIfAbandoned).toBe(5);
    expect(s.daysToCounterpartIfAbandoned).toBe(69);
    expect(s.daysToIdentity).toBe(59);
    const f = projectFutures(s, "2026-01-05");
    expect(f.at(-1)?.abandon).toBe(-64);
  });

  it("half the goal marks the consolidating phase", () => {
    expect(getPhase(32, 64).key).toBe("consolidating");
    expect(getPhase(-32, 64).key).toBe("fading");
  });

  it("flags 1 missed day as warning and 2+ as danger even with positive balance", () => {
    const checks = Array.from({ length: 10 }, (_, i) => addDays(start, i));

    const onTrack = computeHabitState({
      startDate: start,
      goalDays: 21,
      checkDates: checks,
      today: addDays(start, 10),
    });
    expect(getHabitRiskInfo(onTrack)).toEqual({
      level: "none",
      missedStreak: 0,
      recoveredToday: false,
    });

    const warning = computeHabitState({
      startDate: start,
      goalDays: 21,
      checkDates: checks,
      today: addDays(start, 11),
    });
    expect(warning.value).toBe(9);
    expect(getHabitRiskInfo(warning)).toEqual({
      level: "warning",
      missedStreak: 1,
      recoveredToday: false,
    });

    const danger = computeHabitState({
      startDate: start,
      goalDays: 21,
      checkDates: checks,
      today: addDays(start, 12),
    });
    expect(danger.value).toBe(8);
    expect(getHabitRiskInfo(danger)).toEqual({
      level: "danger",
      missedStreak: 2,
      recoveredToday: false,
    });

    const recovered = computeHabitState({
      startDate: start,
      goalDays: 21,
      checkDates: [...checks, addDays(start, 12)],
      today: addDays(start, 12),
    });
    expect(getHabitRiskInfo(recovered)).toEqual({
      level: "none",
      missedStreak: 0,
      recoveredToday: true,
    });
  });
});