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

export function HabitCard({ habit, today, index = 0 }: { habit: HabitWithChecks; today: string; index?: number }) {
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
      className="group min-w-0 animate-rise overflow-hidden rounded-2xl border bg-card p-4 shadow-card transition-colors hover:border-foreground/20 sm:p-6"
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 min-[380px]:grid-cols-[minmax(0,1fr)_auto] min-[380px]:gap-3 sm:flex sm:justify-between sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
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
          <div className="min-w-0">
            <h3 className="truncate text-lg font-bold" title={habit.name}>
              {habit.name}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <PhaseBadge phase={state.phase} />
            </div>
          </div>
        </div>
        <CheckTodayButton
          habit={habit}
          state={state}
          today={today}
          className="w-full shrink-0 px-3 min-[380px]:w-auto sm:px-4"
        />
      </div>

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
    </article>
  );
}
