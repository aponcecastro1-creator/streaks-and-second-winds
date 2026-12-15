import { ArrowRight, Crown, Flame, TrendingDown, TrendingUp } from "lucide-react";
import type { HabitState } from "@/lib/habit-engine";
import { HabitIcon } from "@/lib/habit-icons";
import type { HabitWithChecks } from "@/lib/habits-api";
import { signed } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CheckTodayButton } from "./CheckTodayButton";
import { PhaseBadge } from "./PhaseBadge";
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
  const openDetail = () => onOpenDetail?.(habit.id);

  return (
    <article
      className={cn(
        "group min-w-0 select-none overflow-hidden rounded-2xl border bg-card shadow-card transition-colors [-webkit-touch-callout:none] hover:border-foreground/20",
        !disableEntranceAnimation && "animate-rise",
        compact ? "p-3" : "p-4 sm:p-6",
        established &&
          "border-progress/50 bg-progress/5 shadow-glow-progress hover:border-progress/70",
      )}
      style={disableEntranceAnimation ? undefined : { animationDelay: `${index * 60}ms` }}
      data-checked-today={state.checkedToday}
    >
      <div
        className={cn(
          "grid",
          compact
            ? "grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
            : "grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3",
        )}
      >
        {compact ? (
          <button
            type="button"
            onClick={openDetail}
            aria-label={`Ver evolución de ${habit.name}`}
            className="flex min-w-0 flex-1 cursor-pointer touch-manipulation items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <div
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
                state.value > 0 && "border-progress/30 bg-progress/10 text-progress",
                state.value < 0 && "border-regress/30 bg-regress/10 text-regress",
                state.value === 0 && "border-midpoint/30 bg-midpoint/10 text-midpoint",
              )}
            >
              <HabitIcon name={habit.icon} className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-sm font-bold" title={habit.name}>
                {habit.name}
              </h3>
              <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                Balance{" "}
                <span
                  className={cn(
                    "font-semibold",
                    state.value > 0 && "text-progress",
                    state.value < 0 && "text-regress",
                    state.value === 0 && "text-midpoint",
                  )}
                >
                  {signed(state.value)}
                </span>{" "}
                / {state.goal}
              </div>
            </div>
          </button>
        ) : (
          <div className="col-span-2 flex min-w-0 items-start gap-3">
            <div
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border",
                state.value > 0 && "border-progress/30 bg-progress/10 text-progress",
                state.value < 0 && "border-regress/30 bg-regress/10 text-regress",
                state.value === 0 && "border-midpoint/30 bg-midpoint/10 text-midpoint",
              )}
            >
              <HabitIcon name={habit.icon} className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={openDetail}
                className="block min-w-0 max-w-full cursor-pointer touch-manipulation rounded-sm text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                aria-label={`Ver evolución de ${habit.name}`}
              >
                <h3
                  className="line-clamp-2 text-lg font-bold break-words [overflow-wrap:anywhere]"
                  title={habit.name}
                >
                  {habit.name}
                </h3>
              </button>
            </div>
          </div>
        )}

        {!compact && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <PhaseBadge phase={state.phase} />
          </div>
        )}

        <CheckTodayButton
          habit={habit}
          state={state}
          today={today}
          className={cn("shrink-0 px-3", compact ? "px-2 text-xs" : "sm:px-4")}
        />
      </div>

      {established && (
        <div
          className={cn(
            "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-progress",
            compact ? "mt-2 text-[11px]" : "mt-4 text-xs",
          )}
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Crown className="h-3.5 w-3.5 shrink-0" />
            {compact ? "Establecido" : "Modo Maestría · Hábito establecido"}
          </span>
          <span className="font-mono">
            {state.masteryDays} {state.masteryDays === 1 ? "día" : "días"} en la cima
          </span>
          {!compact && (
            <p className="w-full text-muted-foreground">
              {state.checkedToday
                ? "Hoy mantuviste tu Mejor versión."
                : "Mantén tu Mejor versión: marca también hoy."}
            </p>
          )}
        </div>
      )}

      {!compact && (
        <>
          <div className="mt-5">
            <TugTrack
              value={state.value}
              goal={state.goal}
              identityLabel={habit.identity_label}
              counterpartLabel={habit.counterpart_label}
              pending={!state.checkedToday}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-sm">
            <div className="flex flex-wrap items-center gap-4 text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-midpoint" />
                <span className="font-mono font-semibold text-foreground">
                  {state.currentStreak}
                </span>{" "}
                racha
              </span>
              <span className="inline-flex items-center gap-1.5">
                {state.weekDelta >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-progress" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-regress" />
                )}
                <span
                  className={cn(
                    "font-mono font-semibold",
                    state.weekDelta > 0 && "text-progress",
                    state.weekDelta < 0 && "text-regress",
                    state.weekDelta === 0 && "text-foreground",
                  )}
                >
                  {signed(state.weekDelta)}
                </span>
                esta semana
              </span>
            </div>
            <button
              type="button"
              onClick={openDetail}
              className="inline-flex cursor-pointer touch-manipulation items-center gap-1 font-medium text-foreground/80 transition-colors hover:text-progress"
            >
              Ver evolución{" "}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </>
      )}
    </article>
  );
}
