import { AlertTriangle, ArrowRight, Crown, Flame } from "lucide-react";
import { getHabitRiskInfo, type HabitState } from "@/lib/habit-engine";
import { HabitIcon } from "@/lib/habit-icons";
import { getHabitPriorityMeta } from "@/lib/habit-priority";
import type { HabitWithChecks } from "@/lib/habits-api";
import { signed } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CheckTodayButton } from "./CheckTodayButton";
import { TugTrack } from "./TugTrack";

interface Props {
  habit: HabitWithChecks;
  state: HabitState;
  today: string;
  index?: number;
  compact?: boolean;
  disableEntranceAnimation?: boolean;
  onOpenDetail?: (habitId: string) => void;
}

export function HabitCard({
  habit,
  state,
  today,
  index = 0,
  compact = false,
  disableEntranceAnimation = false,
  onOpenDetail,
}: Props) {
  const established = state.phase.key === "established";
  const risk = getHabitRiskInfo(state);
  const isWarning = risk.level === "warning";
  const isDanger = risk.level === "danger";
  const isAlert = isWarning || isDanger;
  const priorityMeta = getHabitPriorityMeta(habit.priority);
  const openDetail = () => onOpenDetail?.(habit.id);

  return (
    <article
      className={cn(
        "group min-w-0 select-none overflow-hidden rounded-2xl border bg-card shadow-card transition-colors [-webkit-touch-callout:none] hover:border-foreground/20",
        !disableEntranceAnimation && "animate-rise",
        compact ? "p-3" : "p-4 sm:p-5",
        established &&
          !isAlert &&
          "border-progress/50 bg-progress/5 shadow-glow-progress hover:border-progress/70",
        isWarning &&
          "border-midpoint/60 border-l-4 border-l-midpoint bg-midpoint/[0.06] shadow-glow-midpoint hover:border-midpoint/80",
        isDanger &&
          "border-regress/65 border-l-4 border-l-regress bg-regress/[0.09] shadow-glow-regress hover:border-regress/85",
      )}
      style={disableEntranceAnimation ? undefined : { animationDelay: `${index * 60}ms` }}
      data-checked-today={state.checkedToday}
      data-risk-level={risk.level}
    >
      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)_auto] items-center",
          compact ? "gap-2" : "gap-3",
        )}
      >
        <button
          type="button"
          onClick={openDetail}
          aria-label={`Ver evolución de ${habit.name}`}
          className={cn(
            "flex min-w-0 flex-1 cursor-pointer touch-manipulation items-center rounded-lg text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            compact ? "gap-2.5" : "gap-3",
          )}
        >
          <div
            className={cn(
              "flex shrink-0 items-center justify-center rounded-xl border",
              compact ? "h-9 w-9" : "h-11 w-11",
              state.value > 0 && !isAlert && "border-progress/30 bg-progress/10 text-progress",
              (state.value < 0 || isDanger) && "border-regress/50 bg-regress/15 text-regress",
              ((state.value === 0 && !isDanger) || isWarning) &&
                "border-midpoint/50 bg-midpoint/15 text-midpoint",
            )}
          >
            <HabitIcon name={habit.icon} className={compact ? "h-4 w-4" : "h-5 w-5"} />
          </div>

          <div className="min-w-0 flex-1">
            <h3
              className={cn(
                "font-bold",
                compact
                  ? "truncate text-sm"
                  : "line-clamp-2 text-lg leading-tight break-words [overflow-wrap:anywhere]",
              )}
              title={habit.name}
            >
              {habit.name}
            </h3>

            {compact && (
              <div className="mt-0.5 flex flex-nowrap items-center justify-between gap-1.5 text-[11px] tabular-nums text-muted-foreground">
                <div className="flex min-w-0 items-center gap-1 whitespace-nowrap">
                  <span>
                    <span
                      className={cn(
                        "font-semibold",
                        state.value > 0 && !isAlert && "text-progress",
                        (state.value < 0 || isDanger) && "text-regress",
                        ((state.value === 0 && !isDanger) || isWarning) && "text-midpoint",
                      )}
                    >
                      {signed(state.value)}
                    </span>{" "}
                    / {state.goal}
                  </span>
                  <span aria-hidden="true">·</span>
                  {isDanger ? (
                    <span
                      className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-regress"
                      aria-label={`${risk.missedStreak} días sin marcar`}
                    >
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      {risk.missedStreak}d
                    </span>
                  ) : isWarning ? (
                    <span
                      className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-midpoint"
                      aria-label="1 día sin marcar"
                    >
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      1d
                    </span>
                  ) : (
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-0.5 font-semibold",
                        risk.recoveredToday ? "text-progress" : "text-foreground",
                      )}
                      aria-label={`Racha de ${state.currentStreak} días`}
                    >
                      <Flame
                        className={cn(
                          "h-3 w-3 shrink-0",
                          risk.recoveredToday ? "text-progress" : "text-midpoint",
                        )}
                      />
                      {state.currentStreak}
                    </span>
                  )}
                </div>

                <span
                  className={cn(
                    "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none",
                    priorityMeta.badgeClass,
                  )}
                >
                  {priorityMeta.label}
                </span>
              </div>
            )}
          </div>
        </button>

        <CheckTodayButton
          habit={habit}
          state={state}
          today={today}
          compact={compact}
          className={cn("shrink-0 px-3", compact ? "px-2 text-xs" : "sm:px-4")}
        />
      </div>

      {established && !isAlert && (
        <div
          className={cn(
            "flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-progress",
            compact ? "mt-2 text-[11px]" : "mt-3 text-xs",
          )}
        >
          <span className="inline-flex items-center gap-1 font-semibold">
            <Crown className="h-3.5 w-3.5 shrink-0" />
            {compact ? "Establecido" : "Maestría"}
          </span>
          <span className="font-mono">
            {state.masteryDays} {state.masteryDays === 1 ? "día" : "días"} en la cima
          </span>
        </div>
      )}

      {!compact && (
        <>
          <div className="mt-4">
            <TugTrack
              value={state.value}
              goal={state.goal}
              identityLabel={habit.identity_label}
              counterpartLabel={habit.counterpart_label}
              pending={!state.checkedToday}
              riskLevel={risk.level}
            />
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 border-t pt-3 text-sm">
            <div className="flex min-w-0 items-center gap-2.5 text-muted-foreground">
              <div className="flex min-w-[4.75rem] shrink-0 items-center">
                {isDanger ? (
                  <span
                    className="inline-flex items-center gap-1 font-mono font-semibold text-regress"
                    title={`${risk.missedStreak} días seguidos sin marcar`}
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{risk.missedStreak} días</span>
                  </span>
                ) : isWarning ? (
                  <span
                    className="inline-flex items-center gap-1 font-mono font-semibold text-midpoint"
                    title="1 día sin marcar"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>1 día</span>
                  </span>
                ) : (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 font-mono font-semibold",
                      risk.recoveredToday ? "text-progress" : "text-foreground",
                    )}
                    title={
                      risk.recoveredToday
                        ? `Hábito retomado · racha de ${state.currentStreak}`
                        : `Racha actual: ${state.currentStreak}`
                    }
                  >
                    <Flame
                      className={cn(
                        "h-4 w-4 shrink-0",
                        risk.recoveredToday ? "text-progress" : "text-midpoint",
                      )}
                    />
                    <span>{state.currentStreak}</span>
                  </span>
                )}
              </div>

              <span
                className={cn(
                  "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide",
                  priorityMeta.badgeClass,
                )}
              >
                {priorityMeta.label}
              </span>
            </div>

            <button
              type="button"
              onClick={openDetail}
              className="inline-flex shrink-0 cursor-pointer touch-manipulation items-center gap-1 font-medium text-foreground/80 transition-colors hover:text-progress"
            >
              Evolución
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </>
      )}
    </article>
  );
}