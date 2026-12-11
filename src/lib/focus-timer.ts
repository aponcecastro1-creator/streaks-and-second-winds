export type FocusTimerStatus = "idle" | "running" | "paused";

export interface FocusTimerState {
  mode: "timer" | "stopwatch";
  status: FocusTimerStatus;
  targetMs: number;
  accumulatedMs: number;
  startedAt: number | null;
  habitId: string | null;
  label: string;
  autoCheckHabit: boolean;
}

export const FOCUS_PRESETS_MIN = [15, 25, 45, 60] as const;
export const DEFAULT_TIMER_MINUTES = 25;
const FOCUS_STORAGE_KEY = "balance:focus-timer:v1";

export function createInitialFocusTimerState(): FocusTimerState {
  return {
    mode: "timer",
    status: "idle",
    targetMs: DEFAULT_TIMER_MINUTES * 60 * 1000,
    accumulatedMs: 0,
    startedAt: null,
    habitId: null,
    label: "",
    autoCheckHabit: true,
  };
}

export function loadFocusTimerState(): FocusTimerState {
  if (typeof window === "undefined") return createInitialFocusTimerState();
  try {
    const raw = window.localStorage.getItem(FOCUS_STORAGE_KEY);
    if (!raw) return createInitialFocusTimerState();
    const parsed = JSON.parse(raw) as Partial<FocusTimerState>;
    return {
      mode: parsed.mode === "stopwatch" ? "stopwatch" : "timer",
      status:
        parsed.status === "running" || parsed.status === "paused" ? parsed.status : "idle",
      targetMs:
        typeof parsed.targetMs === "number" && parsed.targetMs >= 60_000
          ? parsed.targetMs
          : DEFAULT_TIMER_MINUTES * 60 * 1000,
      accumulatedMs:
        typeof parsed.accumulatedMs === "number" && parsed.accumulatedMs >= 0
          ? parsed.accumulatedMs
          : 0,
      startedAt: typeof parsed.startedAt === "number" ? parsed.startedAt : null,
      habitId: typeof parsed.habitId === "string" && parsed.habitId ? parsed.habitId : null,
      label: typeof parsed.label === "string" ? parsed.label : "",
      autoCheckHabit: typeof parsed.autoCheckHabit === "boolean" ? parsed.autoCheckHabit : true,
    };
  } catch {
    return createInitialFocusTimerState();
  }
}

export function saveFocusTimerState(state: FocusTimerState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function getElapsedMs(state: FocusTimerState, now: number = Date.now()): number {
  const runningDelta =
    state.status === "running" && state.startedAt !== null ? Math.max(0, now - state.startedAt) : 0;
  const raw = state.accumulatedMs + runningDelta;
  return state.mode === "timer" ? Math.min(state.targetMs, raw) : raw;
}

export function getRemainingMs(state: FocusTimerState, now: number = Date.now()): number {
  if (state.mode !== "timer") return 0;
  return Math.max(0, state.targetMs - getElapsedMs(state, now));
}

export function getDisplaySeconds(state: FocusTimerState, now: number = Date.now()): number {
  if (state.mode === "timer") {
    return Math.ceil(getRemainingMs(state, now) / 1000);
  }
  return Math.floor(getElapsedMs(state, now) / 1000);
}

export function getProgressRatio(state: FocusTimerState, now: number = Date.now()): number {
  if (state.mode === "timer") {
    if (state.targetMs <= 0) return 0;
    return Math.min(1, Math.max(0, getElapsedMs(state, now) / state.targetMs));
  }
  const cycleSeconds = 60;
  const elapsedSeconds = Math.floor(getElapsedMs(state, now) / 1000);
  if (elapsedSeconds === 0) return 0;
  return (elapsedSeconds % cycleSeconds || cycleSeconds) / cycleSeconds;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatDurationLabel(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 60) return `${safe} seg`;
  const totalMinutes = Math.round(safe / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${totalMinutes} min`;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} min`;
}