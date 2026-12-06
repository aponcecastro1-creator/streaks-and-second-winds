import { Link } from "@tanstack/react-router";
import { ArrowRight, Flame, TrendingDown, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { computeHabitState } from "@/lib/habit-engine";
import { HabitIcon } from "@/lib/habit-icons";
import type { HabitWithChecks } from "@/lib/habits-api";
import { signed } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CheckTodayButton } from "./CheckTodayButton";
import { PhaseBadge } from "./PhaseBadge";
import { TugTrack } from "./TugTrack";

interface Props {
  habit: HabitWithChecks;
  today: string;
  index?: number;
  compact?: boolean;
}

export function HabitCard({ habit, today, index = 0, compact = false }: Props) {
  const state = useMemo(
    () =>
      computeHabitState({
        startDate: habit.start_date,
        goalDays: habit.goal_days,
        checkDates: habit.habit_checks.map((c) => c.check_date),
        today,
      }),
    [habit, today],
  );

  return (
    <article
      className={cn(
        "group min-w-0 animate-rise overflow-hidden rounded-2xl border bg-card shadow-card transition-colors hover:border-foreground/20",
        compact ? "p-3" : "p-4 sm:p-6",
      )}
      style={{ animationDelay: `${index * 60}ms` }}
      data-checked-today={state.checkedToday}
    >
      <div
        className={cn(
          "grid",
          compact
            ? "grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
            : "grid-cols-[minmax(0,1fr)] items-start gap-4 min-[380px]:grid-cols-[minmax(0,1fr)_auto] min-[380px]:gap-3 sm:flex sm:justify-between sm:gap-4",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              "flex shrink-0 items-center justify-center rounded-xl border",
              compact ? "h-9 w-9" : "h-11 w-11",
              state.value > 0 && "border-progress/30 bg-progress/10 text-progress",
              state.value < 0 && "border-regress/30 bg-regress/10 text-regress",
              state.value === 0 && "border-midpoint/30 bg-midpoint/10 text-midpoint",
            )}
          >
            <HabitIcon name={habit.icon} className={compact ? "h-4 w-4" : "h-5 w-5"} />
          </div>
          <div className="min-w-0">
            <Link
              to="/habitos/$habitId"
              params={{ habitId: habit.id }}
              className="block min-w-0 rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label={`Ver evolución de ${habit.name}`}
            >
              <h3 className={cn("truncate font-bold", compact ? "text-sm" : "text-lg")} title={habit.name}>
                {habit.name}
              </h3>
            </Link>
            {compact ? (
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
            ) : (
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <PhaseBadge phase={state.phase} />
              </div>
            )}
          </div>
        </div>
        <CheckTodayButton
          habit={habit}
          state={state}
          today={today}
          className={cn(
            "shrink-0 px-3",
            compact ? "px-2 text-xs" : "w-full min-[380px]:w-auto sm:px-4",
          )}
        />
      </div>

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
                <span className="font-mono font-semibold text-foreground">{state.currentStreak}</span> racha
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
            <Link
              to="/habitos/$habitId"
              params={{ habitId: habit.id }}
              className="inline-flex items-center gap-1 font-medium text-foreground/80 transition-colors hover:text-progress"
            >
              Ver evolución <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </>
      )}
    </article>
  );
}
