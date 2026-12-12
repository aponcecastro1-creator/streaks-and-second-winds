import { Flame, Pencil, Skull, Target, Trash2, Trophy, X, XCircle } from "lucide-react";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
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
import { formatDay, plural, signed } from "@/lib/format";
import { computeHabitState, type HabitState } from "@/lib/habit-engine";
import { HabitIcon } from "@/lib/habit-icons";
import { useDeleteHabit, type HabitWithChecks } from "@/lib/habits-api";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";
import { CheckTodayButton } from "./CheckTodayButton";
import { HabitCalendar } from "./HabitCalendar";
import { HabitChart } from "./HabitChart";
import { HabitFormDialog } from "./HabitFormDialog";
import { PhaseBadge } from "./PhaseBadge";
import { PhaseLadder } from "./PhaseLadder";
import { TugTrack } from "./TugTrack";

interface BodyProps {
  habit: HabitWithChecks;
  state: HabitState;
  today: string;
  hoursLeft: number;
  minutesLeft: number;
  chartReady?: boolean;
}

export function HabitDetailBody({
  habit,
  state,
  today,
  hoursLeft,
  minutesLeft,
  chartReady = true,
}: BodyProps) {
  return (
    <div className="space-y-6">
      {/* Balance */}
      <section className="rounded-3xl border bg-card p-5 shadow-card sm:p-7">
        <TugTrack
          value={state.value}
          goal={state.goal}
          identityLabel={habit.identity_label}
          counterpartLabel={habit.counterpart_label}
          size="lg"
          pending={!state.checkedToday}
        />

        <div className="mt-6 flex flex-col items-center justify-between gap-4 border-t pt-5 sm:flex-row">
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
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Balance actual" value={`${signed(state.value)} / ${state.goal}`} tone={state.value > 0 ? "progress" : state.value < 0 ? "regress" : "midpoint"} />
        <Stat label="Racha actual" value={plural(state.currentStreak, "día", "días")} icon={<Flame className="h-4 w-4 text-midpoint" />} />
        <Stat label="Mejor racha" value={plural(state.bestStreak, "día", "días")} icon={<Trophy className="h-4 w-4 text-progress" />} />
        <Stat label="Días sin marcar" value={String(state.missedDays)} icon={<XCircle className="h-4 w-4 text-regress" />} />
      </section>

      {/* Two futures */}
      <section>
        <h2 className="text-xl font-bold sm:text-2xl">Dos futuros posibles</h2>
        <p className="mt-1 text-sm text-muted-foreground">Lo que pasa si sigues… y lo que pasa si lo dejas hoy.</p>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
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
      <section className="min-w-0 overflow-hidden rounded-3xl border bg-card p-4 shadow-card sm:p-6">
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
          {chartReady ? (
            <HabitChart
              state={state}
              today={today}
              identityLabel={habit.identity_label}
              counterpartLabel={habit.counterpart_label}
            />
          ) : (
            <div className="h-72 w-full rounded-xl bg-surface/40 sm:h-80" aria-hidden="true" />
          )}
        </div>
      </section>

      <section className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 overflow-hidden rounded-3xl border bg-card p-4 shadow-card sm:p-6">
          <h2 className="text-xl font-bold">Calendario</h2>
          <p className="mb-4 text-sm text-muted-foreground">Cada día cuenta: verde suma, rojo resta.</p>
          <HabitCalendar state={state} today={today} />
        </div>
        <div className="min-w-0 rounded-3xl border bg-card p-4 shadow-card sm:p-6">
          <h2 className="text-xl font-bold">Fases</h2>
          <PhaseLadder current={state.phase} identity={habit.identity_label} counterpart={habit.counterpart_label} />
        </div>
      </section>
    </div>
  );
}

interface DialogProps {
  habit: HabitWithChecks | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function HabitDetailDialog({ habit, open, onOpenChange }: DialogProps) {
  const titleId = useId();
  const { today, hoursLeft, minutesLeft } = useToday();
  const del = useDeleteHabit();
  const [mounted, setMounted] = useState(false);
  const [entered, setEntered] = useState(false);
  const [chartReady, setChartReady] = useState(false);

  const shouldOpen = open && Boolean(habit);

  useEffect(() => {
    if (shouldOpen) {
      setMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        setEntered(true);
        raf2 = window.requestAnimationFrame(() => {
          setChartReady(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    setEntered(false);
    setChartReady(false);
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [shouldOpen]);

  useEffect(() => {
    if (!shouldOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const openDialogs = document.querySelectorAll(
        '[role="dialog"]:not([data-state="closed"]), [role="alertdialog"]:not([data-state="closed"])',
      );
      if (openDialogs.length <= 1) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shouldOpen, onOpenChange]);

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

  if (typeof document === "undefined" || !mounted || !habit || !state) {
    return null;
  }

  const onDelete = async () => {
    try {
      onOpenChange(false);
      await del.mutateAsync(habit.id);
      toast("Hábito movido a la papelera", {
        description: "Puedes restablecerlo desde Papelera con todo su avance.",
      });
    } catch {
      toast.error("No se pudo eliminar.");
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4">
      <div
        aria-hidden="true"
        onClick={() => onOpenChange(false)}
        className={cn(
          "absolute inset-0 bg-black/75 transition-opacity duration-200 ease-out",
          entered ? "opacity-100" : "opacity-0",
        )}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-state={entered ? "open" : "closed"}
        className={cn(
          "relative z-10 flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border bg-background shadow-2xl transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform",
          entered ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0",
        )}
      >
        <header className="shrink-0 border-b border-border/70 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border sm:h-11 sm:w-11",
                  state.value > 0 && "border-progress/30 bg-progress/10 text-progress",
                  state.value < 0 && "border-regress/30 bg-regress/10 text-regress",
                  state.value === 0 && "border-midpoint/30 bg-midpoint/10 text-midpoint",
                )}
              >
                <HabitIcon name={habit.icon} className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="truncate text-lg font-extrabold sm:text-2xl">
                  {habit.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:text-sm">
                  <PhaseBadge phase={state.phase} />
                  <span>Desde el {formatDay(habit.start_date, "d 'de' MMMM yyyy")}</span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <HabitFormDialog
                habit={habit}
                trigger={
                  <Button variant="outline" size="icon" aria-label="Editar hábito" className="h-9 w-9">
                    <Pencil className="h-4 w-4" />
                  </Button>
                }
              />
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="Eliminar hábito" className="h-9 w-9">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>¿Mover "{habit.name}" a la papelera?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Podrás restablecerlo más adelante con su fecha de inicio y días marcados desde la papelera.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={onDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                      Mover a papelera
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onOpenChange(false)}
                aria-label="Cerrar evolución"
                className="h-9 w-9"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 pb-6 pt-4 sm:px-6 sm:pb-8 sm:pt-5">
          <HabitDetailBody
            habit={habit}
            state={state}
            today={today}
            hoursLeft={hoursLeft}
            minutesLeft={minutesLeft}
            chartReady={chartReady}
          />
        </div>
      </div>
    </div>,
    document.body,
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