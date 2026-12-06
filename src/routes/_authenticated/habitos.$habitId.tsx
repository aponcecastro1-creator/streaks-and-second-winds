import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Flame, Pencil, Skull, Target, Trash2, Trophy, XCircle } from "lucide-react";
import { lazy, Suspense, useMemo, type ReactNode } from "react";
import { toast } from "sonner";
import { CheckTodayButton } from "@/components/habit/CheckTodayButton";
import { HabitCalendar } from "@/components/habit/HabitCalendar";
import { HabitFormDialog } from "@/components/habit/HabitFormDialog";
import { PhaseBadge } from "@/components/habit/PhaseBadge";
import { PhaseLadder } from "@/components/habit/PhaseLadder";
import { TugTrack } from "@/components/habit/TugTrack";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { computeHabitState } from "@/lib/habit-engine";
import { HabitIcon } from "@/lib/habit-icons";
import { habitsQueryOptions, useDeleteHabit } from "@/lib/habits-api";
import { formatDay, plural, signed } from "@/lib/format";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

const HabitChart = lazy(() =>
  import("@/components/habit/HabitChart").then((module) => ({ default: module.HabitChart })),
);

export const Route = createFileRoute("/_authenticated/habitos/$habitId")({
  loader: async ({ context, params }) => {
    const habits = await context.queryClient.ensureQueryData(habitsQueryOptions());
    if (!habits.some((h) => h.id === params.habitId)) throw notFound();
  },
  head: () => ({
    meta: [
      { title: "Evolución del hábito — Balance" },
      { name: "description", content: "Mira cómo avanza o retrocede tu hábito y las consecuencias de abandonarlo." },
      { property: "og:title", content: "Evolución del hábito — Balance" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:description", content: "Avance, retroceso, punto medio y consecuencias de abandonar tu hábito." },
    ],
  }),
  notFoundComponent: () => (
    <main className="mx-auto max-w-3xl px-4 py-20 text-center">
      <h1 className="text-3xl font-bold">Este hábito no existe</h1>
      <Link to="/habitos" className="mt-6 inline-block text-progress hover:underline">
        Volver a mis hábitos
      </Link>
    </main>
  ),
  component: HabitDetail,
});

function HabitDetail() {
  const { habitId } = Route.useParams();
  const { data: habits } = useSuspenseQuery(habitsQueryOptions());
  const habit = habits.find((h) => h.id === habitId);
  const { today, hoursLeft, minutesLeft } = useToday();
  const navigate = useNavigate();
  const del = useDeleteHabit();

  const state = useMemo(
    () =>
      habit
        ? computeHabitState({
            startDate: habit.start_date,
            goalDays: habit.goal_days,
            checkDates: habit.habit_checks.map((c) => c.check_date),
            today,
          })
        : null,
    [habit, today],
  );

  if (!habit || !state) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-3xl font-bold">Este hábito ya no existe</h1>
        <Link to="/habitos" className="mt-6 inline-block text-progress hover:underline">
          Volver a mis hábitos
        </Link>
      </main>
    );
  }

  const onDelete = async () => {
    try {
      await navigate({ to: "/habitos" });
      await del.mutateAsync(habit.id);
      toast("Hábito eliminado");
    } catch {
      toast.error("No se pudo eliminar.");
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl overflow-x-hidden px-4 pb-24 pt-8 sm:px-6">
      <Link
        to="/habitos"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4 shrink-0" /> Mis hábitos
      </Link>

      {/* Header */}
      <section className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-4 min-[420px]:grid-cols-[minmax(0,1fr)_auto] min-[420px]:gap-3 sm:flex sm:flex-wrap sm:justify-between sm:gap-6">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <div
            className={cn(
              "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border sm:h-14 sm:w-14",
              state.value > 0 && "border-progress/30 bg-progress/10 text-progress",
              state.value < 0 && "border-regress/30 bg-regress/10 text-regress",
              state.value === 0 && "border-midpoint/30 bg-midpoint/10 text-midpoint",
            )}
          >
            <HabitIcon name={habit.icon} className="h-6 w-6 sm:h-7 sm:w-7" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold [overflow-wrap:anywhere] min-[380px]:text-3xl sm:text-4xl">
              {habit.name}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <PhaseBadge phase={state.phase} />
              <span>Desde el {formatDay(habit.start_date, "d 'de' MMMM yyyy")}</span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2">
          <HabitFormDialog
            habit={habit}
            trigger={
              <Button variant="outline" size="icon" aria-label="Editar hábito">
                <Pencil />
              </Button>
            }
          />
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Eliminar hábito">
                <Trash2 />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Eliminar "{habit.name}"?</AlertDialogTitle>
                <AlertDialogDescription>
                  Se borrará todo su historial. Esta acción no se puede deshacer.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={onDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                  Eliminar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </section>

      {/* Balance */}
      <section className="mt-8 rounded-3xl border bg-card p-6 shadow-card sm:p-8">
        <TugTrack
          value={state.value}
          goal={state.goal}
          identityLabel={habit.identity_label}
          counterpartLabel={habit.counterpart_label}
          size="lg"
          pending={!state.checkedToday}
        />
        <div className="mt-6 flex flex-col items-center justify-between gap-4 border-t pt-6 sm:flex-row">
          <p className="text-center text-sm text-muted-foreground sm:text-left">
            {state.checkedToday ? (
              <span className="text-progress">Hoy ya sumaste +1. Vuelve mañana para seguir avanzando.</span>
            ) : (
              <>
                Quedan <span className="font-semibold text-midpoint">{hoursLeft} h {minutesLeft} min</span>. Si no
                marcas hoy, retrocederás a <span className="font-mono text-regress">{signed(Math.max(-state.goal, state.value - 1))}</span>.
              </>
            )}
          </p>
          <CheckTodayButton habit={habit} state={state} today={today} size="xl" className="w-full sm:w-auto" />
        </div>
      </section>

      {/* Stats */}
      <section className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Balance actual" value={`${signed(state.value)} / ${state.goal}`} tone={state.value > 0 ? "progress" : state.value < 0 ? "regress" : "midpoint"} />
        <Stat label="Racha actual" value={plural(state.currentStreak, "día", "días")} icon={<Flame className="h-4 w-4 text-midpoint" />} />
        <Stat label="Mejor racha" value={plural(state.bestStreak, "día", "días")} icon={<Trophy className="h-4 w-4 text-progress" />} />
        <Stat label="Días sin marcar" value={String(state.missedDays)} icon={<XCircle className="h-4 w-4 text-regress" />} />
      </section>

      {/* Two futures */}
      <section className="mt-10">
        <h2 className="text-2xl font-bold">Dos futuros posibles</h2>
        <p className="mt-1 text-muted-foreground">Lo que pasa si sigues… y lo que pasa si lo dejas hoy.</p>
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          <div className="min-w-0 rounded-2xl border border-progress/30 bg-progress/5 p-5 [overflow-wrap:anywhere] sm:p-6">
            <div className="flex items-center gap-2 text-progress">
              <Target className="h-5 w-5" />
              <h3 className="text-lg font-bold">Si continúas</h3>
            </div>
            {state.daysToIdentity === 0 ? (
              <p className="mt-3 text-sm">
                Ya eres <strong className="text-progress">"{habit.identity_label}"</strong>. Cada día marcado lo
                mantiene; cada día sin marcar te aleja.
              </p>
            ) : (
              <>
                <p className="mt-3 font-mono text-4xl font-bold text-progress">{state.daysToIdentity}</p>
                <p className="text-sm text-muted-foreground">días seguidos más</p>
                <p className="mt-3 text-sm">
                  El <strong>{state.identityDate && formatDay(state.identityDate)}</strong> serás{" "}
                  <strong className="text-progress">"{habit.identity_label}"</strong>.
                </p>
              </>
            )}
          </div>

          <div className="min-w-0 rounded-2xl border border-regress/30 bg-regress/5 p-5 [overflow-wrap:anywhere] sm:p-6">
            <div className="flex items-center gap-2 text-regress">
              <Skull className="h-5 w-5" />
              <h3 className="text-lg font-bold">Si abandonas</h3>
            </div>
            {state.daysToCounterpartIfAbandoned === 0 ? (
              <p className="mt-3 text-sm">
                Ya eres <strong className="text-regress">"{habit.counterpart_label}"</strong>. Marca hoy para empezar a
                volver.
              </p>
            ) : (
              <ul className="mt-3 space-y-3 text-sm">
                {state.daysToMidpointIfAbandoned > 0 && state.midpointDate && (
                  <li className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-midpoint" />
                    <span>
                      En <strong className="font-mono">{plural(state.daysToMidpointIfAbandoned, "día", "días")}</strong>{" "}
                      ({formatDay(state.midpointDate)}) vuelves al <strong className="text-midpoint">punto medio</strong>: todo lo ganado, perdido.
                    </span>
                  </li>
                )}
                {state.value > -Math.ceil(state.goal / 2) && (
                  <li className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-regress/60" />
                    <span>
                      En <strong className="font-mono">{plural(state.value + Math.ceil(state.goal / 2), "día", "días")}</strong>{" "}
                      el hábito estará <strong>desvaneciéndose</strong>.
                    </span>
                  </li>
                )}
                <li className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-regress" />
                  <span>
                    En <strong className="font-mono">{plural(state.daysToCounterpartIfAbandoned, "día", "días")}</strong>{" "}
                    ({state.counterpartDate && formatDay(state.counterpartDate)}) te conviertes en{" "}
                    <strong className="text-regress">"{habit.counterpart_label}"</strong>.
                  </span>
                </li>
              </ul>
            )}
            {habit.consequences && (
              <blockquote className="mt-5 border-l-2 border-regress/50 pl-4 text-sm italic text-foreground/80">
                {habit.consequences}
              </blockquote>
            )}
          </div>
        </div>
      </section>

      {/* Chart */}
      <section className="mt-10 min-w-0 overflow-hidden rounded-3xl border bg-card p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Avance y retroceso</h2>
            <p className="text-sm text-muted-foreground">Historial real y las dos proyecciones desde hoy.</p>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-5 bg-progress" /> Historial</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0 w-5 border-t-2 border-dashed border-progress" /> Si continúas</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0 w-5 border-t-2 border-dashed border-regress" /> Si abandonas</span>
          </div>
        </div>
        <div className="mt-4">
          <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-surface sm:h-80" aria-label="Cargando gráfica" />}>
            <HabitChart state={state} today={today} identityLabel={habit.identity_label} counterpartLabel={habit.counterpart_label} />
          </Suspense>
        </div>
      </section>

      <section className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 overflow-hidden rounded-3xl border bg-card p-4 shadow-card sm:p-6">
          <h2 className="text-xl font-bold">Calendario</h2>
          <p className="mb-4 text-sm text-muted-foreground">Cada día cuenta: verde suma, rojo resta.</p>
          <HabitCalendar state={state} today={today} />
        </div>
        <div className="min-w-0 rounded-3xl border bg-card p-4 shadow-card sm:p-6">
          <h2 className="mb-4 text-xl font-bold">Fases</h2>
          <PhaseLadder current={state.phase} identity={habit.identity_label} counterpart={habit.counterpart_label} />
        </div>
      </section>
    </main>
  );
}

function Stat({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon?: ReactNode;
  tone?: "progress" | "regress" | "midpoint";
}) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <div
        className={cn(
          "mt-1 font-mono text-xl font-bold",
          tone === "progress" && "text-progress",
          tone === "regress" && "text-regress",
          tone === "midpoint" && "text-midpoint",
        )}
      >
        {value}
      </div>
    </div>
  );
}
