/**
 * Habit balance engine.
 *
 * Every habit lives on a scale from -goal (the counterpart) to +goal (the identity),
 * starting at 0 (the midpoint).
 * - A day marked manually: +1.
 * - A past day not marked: -1 (automatic regression when the day ends).
 * - Today, while still unmarked: no change yet (pending until midnight).
 * The value is always clamped to [-goal, +goal].
 */

const MS_DAY = 86_400_000;

export type ISODate = string; // YYYY-MM-DD

export function parseISODate(iso: ISODate): number {
  const [y = 1970, m = 1, d = 1] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function formatISODate(ms: number): ISODate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(iso: ISODate, n: number): ISODate {
  return formatISODate(parseISODate(iso) + n * MS_DAY);
}

export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round((parseISODate(to) - parseISODate(from)) / MS_DAY);
}

/** Today's date in the user's local timezone. */
export function localToday(now: Date = new Date()): ISODate {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export type DayStatus = "checked" | "missed" | "pending";

export interface TimelinePoint {
  date: ISODate;
  value: number;
  status: DayStatus;
}

export type PhaseKey =
  | "lost"
  | "fading"
  | "slipping"
  | "midpoint"
  | "building"
  | "consolidating"
  | "established";

export type PhaseTone = "regress" | "midpoint" | "progress";

export interface PhaseInfo {
  key: PhaseKey;
  label: string;
  tone: PhaseTone;
  range: string;
}

/** Ordered from the counterpart to the identity. */
export const PHASES: PhaseInfo[] = [
  { key: "lost", label: "Peor versión alcanzada", tone: "regress", range: "−100%" },
  { key: "fading", label: "Desvaneciéndose", tone: "regress", range: "−99% a −50%" },
  { key: "slipping", label: "Retrocediendo", tone: "regress", range: "−49% a −1%" },
  { key: "midpoint", label: "Punto medio", tone: "midpoint", range: "0" },
  { key: "building", label: "Construyendo", tone: "progress", range: "1% a 49%" },
  { key: "consolidating", label: "Consolidando", tone: "progress", range: "50% a 99%" },
  { key: "established", label: "Hábito establecido", tone: "progress", range: "100%" },
];

export function getPhase(value: number, goal: number): PhaseInfo {
  const r = value / goal;
  let key: PhaseKey;
  if (r >= 1) key = "established";
  else if (r >= 0.5) key = "consolidating";
  else if (r > 0) key = "building";
  else if (r === 0) key = "midpoint";
  else if (r > -0.5) key = "slipping";
  else if (r > -1) key = "fading";
  else key = "lost";
  return PHASES.find((p) => p.key === key)!;
}

export function describePhase(key: PhaseKey, identity: string, counterpart: string): string {
  switch (key) {
    case "established":
      return `Ya eres "${identity}". Si dejas de practicar, empezarás a perderlo.`;
    case "consolidating":
      return `Pasaste la mitad del camino: el hábito empieza a sentirse natural.`;
    case "building":
      return `Estás construyendo el camino hacia "${identity}".`;
    case "midpoint":
      return `Equilibrio. Cada día decide hacia qué lado se inclina la balanza.`;
    case "slipping":
      return `Lo que habías ganado se está perdiendo día a día.`;
    case "fading":
      return `El hábito se desvanece: "${counterpart}" está cada vez más cerca.`;
    case "lost":
      return `Te has convertido en "${counterpart}". Marca hoy para empezar a volver.`;
  }
}

export interface HabitInput {
  startDate: ISODate;
  goalDays: number;
  checkDates: Iterable<ISODate>;
  today: ISODate;
}

export interface HabitState {
  goal: number;
  value: number;
  /** value / goal, between -1 and 1 */
  ratio: number;
  phase: PhaseInfo;
  points: TimelinePoint[];
  checkedToday: boolean;
  currentStreak: number;
  bestStreak: number;
  /** Consecutive checked days at +goal; pending today does not increment or reset it. */
  masteryDays: number;
  checkedDays: number;
  missedDays: number;
  /** Net change over the last 7 days (including today). */
  weekDelta: number;
  /** Days of marking needed to reach +goal (0 if already there). */
  daysToIdentity: number;
  /** Date by which the identity is reached if every day is marked from now on. */
  identityDate: ISODate | null;
  /** Missed days until the midpoint (0) if the habit is abandoned now. */
  daysToMidpointIfAbandoned: number;
  midpointDate: ISODate | null;
  /** Missed days until the counterpart (-goal) if the habit is abandoned now. */
  daysToCounterpartIfAbandoned: number;
  counterpartDate: ISODate | null;
}

export function clampValue(value: number, goal: number): number {
  return Math.max(-goal, Math.min(goal, value));
}

export function computeHabitState({
  startDate,
  goalDays,
  checkDates,
  today,
}: HabitInput): HabitState {
  const goal = Math.max(1, Math.floor(goalDays));
  const checks = new Set(checkDates);
  const points: TimelinePoint[] = [];

  let value = 0;
  let run = 0;
  let bestStreak = 0;
  let checkedDays = 0;
  let missedDays = 0;
  let masteryDays = 0;

  const totalDays = daysBetween(startDate, today);
  for (let i = 0; i <= totalDays; i++) {
    const date = addDays(startDate, i);
    const isToday = date === today;
    let status: DayStatus;
    if (checks.has(date)) {
      value = clampValue(value + 1, goal);
      status = "checked";
      checkedDays++;
      run++;
      bestStreak = Math.max(bestStreak, run);
      masteryDays = value === goal ? masteryDays + 1 : 0;
    } else if (isToday) {
      status = "pending";
    } else {
      value = clampValue(value - 1, goal);
      status = "missed";
      missedDays++;
      run = 0;
      masteryDays = 0;
    }
    points.push({ date, value, status });
  }

  const checkedToday = checks.has(today) && totalDays >= 0;

  // Current streak: consecutive checked days ending today (or yesterday while today is pending).
  let currentStreak = 0;
  for (let i = points.length - 1; i >= 0; i--) {
    const p = points[i]!;
    if (p.status === "pending") continue;
    if (p.status === "checked") currentStreak++;
    else break;
  }

  const weekAgoIndex = points.length - 8;
  const weekBase = weekAgoIndex >= 0 ? points[weekAgoIndex]!.value : 0;
  const weekDelta = value - weekBase;

  // Continue: marking today (if pending) counts as the first of the needed days.
  const daysToIdentity = goal - value;
  const identityDate =
    daysToIdentity === 0
      ? null
      : addDays(today, checkedToday ? daysToIdentity : daysToIdentity - 1);

  // Abandon: the first penalty lands when today ends (if unmarked) or when tomorrow ends.
  const firstPenaltyOffset = checkedToday ? 1 : 0;
  const daysToMidpointIfAbandoned = Math.max(0, value);
  const midpointDate =
    daysToMidpointIfAbandoned === 0
      ? null
      : addDays(today, firstPenaltyOffset + daysToMidpointIfAbandoned - 1);
  const daysToCounterpartIfAbandoned = value + goal;
  const counterpartDate =
    daysToCounterpartIfAbandoned === 0
      ? null
      : addDays(today, firstPenaltyOffset + daysToCounterpartIfAbandoned - 1);

  return {
    goal,
    value,
    ratio: value / goal,
    phase: getPhase(value, goal),
    points,
    checkedToday,
    currentStreak,
    bestStreak,
    masteryDays,
    checkedDays,
    missedDays,
    weekDelta,
    daysToIdentity,
    identityDate,
    daysToMidpointIfAbandoned,
    midpointDate,
    daysToCounterpartIfAbandoned,
    counterpartDate,
  };
}

export type HabitRiskLevel = "none" | "warning" | "danger";

export interface HabitRiskInfo {
  level: HabitRiskLevel;
  missedStreak: number;
  recoveredToday: boolean;
}

/**
 * Classifies short-term drop risk even while the accumulated balance stays positive:
 * - 1 consecutive missed day (today unmarked) -> "warning" (amber)
 * - 2+ consecutive missed days (today unmarked) -> "danger" (coral/red)
 * - Checking today immediately clears the alert and flags `recoveredToday` if coming off a miss.
 */
export function getHabitRiskInfo(state: HabitState): HabitRiskInfo {
  if (state.checkedToday) {
    let priorMissed = 0;
    for (let i = state.points.length - 2; i >= 0; i--) {
      const p = state.points[i]!;
      if (p.status === "missed") priorMissed++;
      else break;
    }
    return {
      level: "none",
      missedStreak: 0,
      recoveredToday: priorMissed >= 1,
    };
  }

  let missedStreak = 0;
  for (let i = state.points.length - 1; i >= 0; i--) {
    const p = state.points[i]!;
    if (p.status === "pending") continue;
    if (p.status === "missed") missedStreak++;
    else break;
  }

  if (missedStreak >= 2) {
    return { level: "danger", missedStreak, recoveredToday: false };
  }
  if (missedStreak === 1) {
    return { level: "warning", missedStreak, recoveredToday: false };
  }
  return { level: "none", missedStreak: 0, recoveredToday: false };
}

export interface ProjectionPoint {
  date: ISODate;
  continue: number | null;
  abandon: number | null;
}

/** Future paths from today: marking every day vs. never marking again. */
export function projectFutures(state: HabitState, today: ISODate): ProjectionPoint[] {
  const { value, goal, checkedToday } = state;
  const horizon = Math.min(2 * goal, Math.max(goal - value, value + goal));
  const out: ProjectionPoint[] = [];
  // If today is still pending, today's end value differs per path.
  const startOffset = checkedToday ? 1 : 0;
  for (let i = 0; i < horizon; i++) {
    const step = i + 1;
    out.push({
      date: addDays(today, startOffset + i),
      continue: clampValue(value + step, goal),
      abandon: clampValue(value - step, goal),
    });
  }
  return out;
}

/** Milestones crossed when moving between two values (for celebrations / warnings). */
export function crossedMilestone(
  before: number,
  after: number,
  goal: number,
): "identity" | "half" | "midpoint-up" | "midpoint-down" | "counterpart" | null {
  const half = Math.ceil(goal / 2);
  if (after >= goal && before < goal) return "identity";
  if (after >= half && before < half) return "half";
  if (after > 0 && before <= 0) return "midpoint-up";
  if (after <= -goal && before > -goal) return "counterpart";
  if (after <= 0 && before > 0) return "midpoint-down";
  return null;
}