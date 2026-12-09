import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Clock, LayoutGrid, List, Plus, Scale } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { HabitFormDialog } from "@/components/habit/HabitFormDialog";
import { HabitList } from "@/components/habit/HabitList";
import { TugTrack } from "@/components/habit/TugTrack";
import { Button } from "@/components/ui/button";
import { computeHabitState } from "@/lib/habit-engine";
import { filterHabits, sortHabitsForToday, type HabitFilter } from "@/lib/habit-list";
import { habitsQueryOptions } from "@/lib/habits-api";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

const HABIT_VIEW_KEY = "balance:habit-view";

export const Route = createFileRoute("/_authenticated/habitos/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(habitsQueryOptions()),
  head: () => ({
    meta: [
      { title: "Mis hábitos — Balance" },
      { name: "description", content: "Marca tus hábitos de hoy y mira hacia dónde se inclina cada balanza." },
      { property: "og:title", content: "Mis hábitos — Balance" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:description", content: "Marca tus hábitos de hoy y mira hacia dónde se inclina cada balanza." },
    ],
  }),
  pendingComponent: () => (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="h-40 animate-pulse rounded-2xl bg-card" />
    </main>
  ),
  component: HabitsView,
});

export function HabitsView() {
  const { data: habits } = useSuspenseQuery(habitsQueryOptions());
  const { today, hoursLeft, minutesLeft } = useToday();
  const navigate = useNavigate();
  const [compact, setCompact] = useState(false);
  const [filter, setFilter] = useState<HabitFilter>("all");

  useEffect(() => {
    try {
      setCompact(window.localStorage.getItem(HABIT_VIEW_KEY) === "compact");
    } catch {
      // The view toggle still works when storage is unavailable.
    }
  }, []);

  const statesById = useMemo(
    () =>
      new Map(
        habits.map((habit) => [
          habit.id,
          computeHabitState({
            startDate: habit.start_date,
            goalDays: habit.goal_days,
            checkDates: habit.habit_checks.map((check) => check.check_date),
            today,
          }),
        ] as const),
      ),
    [habits, today],
  );

  const orderedHabits = useMemo(
    () => sortHabitsForToday(habits, (habit) => statesById.get(habit.id)?.checkedToday ?? false),
    [habits, statesById],
  );

  const summary = useMemo(() => {
    const states = Array.from(statesById.values());
    return {
      done: states.filter((state) => state.checkedToday).length,
      pending: states.filter((state) => !state.checkedToday).length,
      bestStreak: Math.max(0, ...states.map((state) => state.bestStreak)),
      established: states.filter((state) => state.phase.key === "established").length,
    };
  }, [statesById]);

  const visibleHabits = useMemo(
    () => filterHabits(orderedHabits, filter, (habit) => statesById.get(habit.id)?.phase.key === "established"),
    [orderedHabits, filter, statesById],
  );

  const filters: { key: HabitFilter; label: string; count: number }[] = [
    { key: "all", label: "Todos", count: habits.length },
    { key: "building", label: "En camino", count: habits.length - summary.established },
    { key: "established", label: "Establecidos", count: summary.established },
  ];

  const toggleCompact = () => {
    const next = !compact;
    setCompact(next);
    try {
      window.localStorage.setItem(HABIT_VIEW_KEY, next ? "compact" : "normal");
    } catch {
      // Persistence is optional; never block the view change.
    }
  };

  const newHabitButton = (
    <Button variant="hero" size="lg" className="w-full min-[420px]:w-auto">
      <Plus /> Nuevo hábito
    </Button>
  );

  return (
    <main className="mx-auto w-full max-w-5xl overflow-x-clip px-4 pb-24 pt-8 sm:px-6 sm:pt-10">
      <div className="flex flex-col items-stretch gap-4 min-[420px]:flex-row min-[420px]:items-end min-[420px]:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Hoy</p>
          <h1 className="mt-1 truncate text-3xl font-extrabold min-[380px]:text-4xl sm:text-5xl">Tus hábitos</h1>
        </div>
        <HabitFormDialog
          trigger={newHabitButton}
          onCreated={(id) => navigate({ to: "/habitos/$habitId", params: { habitId: id } })}
        />
      </div>

      {habits.length > 0 && (
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <div
            className={cn(
              "rounded-2xl border p-4 sm:col-span-1",
              summary.pending > 0 ? "border-midpoint/40 bg-midpoint/5" : "border-progress/40 bg-progress/5",
            )}
          >
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" /> Quedan {hoursLeft} h {minutesLeft} min
            </div>
            <p className="mt-1 text-sm">
              {summary.pending > 0 ? (
                <>
                  <span className="font-semibold text-midpoint">{summary.pending} sin marcar.</span> A medianoche
                  retrocederán un día.
                </>
              ) : (
                <span className="font-semibold text-progress">¡Todo marcado hoy! La balanza está a tu favor.</span>
              )}
            </p>
          </div>
          <Stat label="Marcados hoy" value={`${summary.done}/${habits.length}`} />
          <Stat label="Mejor racha" value={summary.bestStreak === 1 ? "1 día" : `${summary.bestStreak} días`} />
        </div>
      )}

      {habits.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-dashed bg-card/50 p-8 text-center sm:p-12">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-midpoint/10 text-midpoint">
            <Scale className="h-7 w-7" />
          </div>
          <h2 className="mt-5 text-2xl font-bold">Crea tu primera balanza</h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            Por ejemplo: 64 días practicando guitarra para saber tocar un instrumento… o 64 días sin practicar para
            convertirte en alguien sin talento musical.
          </p>
          <div className="mx-auto mt-8 max-w-lg rounded-2xl border bg-card p-5 text-left">
            <TugTrack value={0} goal={64} identityLabel="Saber tocar un instrumento" counterpartLabel="Sin talento musical" pending />
          </div>
          <div className="mt-8">
            <HabitFormDialog
              trigger={newHabitButton}
              onCreated={(id) => navigate({ to: "/habitos/$habitId", params: { habitId: id } })}
            />
          </div>
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Filtrar hábitos" className="grid w-full grid-cols-3 gap-1 rounded-lg border bg-card p-1 sm:w-auto">
              {filters.map((item) => (
                <Button key={item.key} type="button" variant={filter === item.key ? "secondary" : "ghost"} size="sm" className="min-w-0 gap-1 px-1.5 text-xs sm:px-3 sm:text-sm" aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}>
                  {item.label} <span className="font-mono text-muted-foreground">{item.count}</span>
                </Button>
              ))}
            </div>
            <Button
              type="button"
              variant={compact ? "secondary" : "outline"}
              size="sm"
              onClick={toggleCompact}
              aria-pressed={compact}
              aria-label={compact ? "Cambiar a vista normal" : "Cambiar a vista compacta"}
            >
              {compact ? <LayoutGrid /> : <List />}
              {compact ? "Vista normal" : "Vista compacta"}
            </Button>
          </div>
          {visibleHabits.length > 0 ? (
            <HabitList habits={visibleHabits} statesById={statesById} today={today} compact={compact} />
          ) : (
            <div className="py-12 text-center" role="status">
              <p className="font-semibold">{filter === "established" ? "Aún no hay hábitos establecidos" : "Todos tus hábitos están establecidos"}</p>
              <p className="mt-2 text-sm text-muted-foreground">{filter === "established" ? "Cada día marcado te acerca a tu Mejor versión." : "Sigue marcándolos para mantener tu Mejor versión."}</p>
            </div>
          )}
        </>
      )}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-2xl font-bold">{value}</div>
    </div>
  );
}