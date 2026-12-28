import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Flame,
  Pencil,
  Skull,
  Target,
  Trash2,
  Trophy,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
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
import { computeHabitState, getHabitRiskInfo, type HabitState } from "@/lib/habit-engine";
import { HabitIcon } from "@/lib/habit-icons";
import { useDeleteHabit, type HabitWithChecks } from "@/lib/habits-api";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";
import { CheckTodayButton } from "./CheckTodayButton";
import { HabitCalendar } from "./HabitCalendar";
import { HabitChart } from "./HabitChart";
import { HabitFormDialog } from "./HabitFormDialog";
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
  const risk = getHabitRiskInfo(state);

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
          riskLevel={risk.level}
        />
        <div className="mt-6 flex flex-col items-center justify-between gap-4 border-t pt-5 sm:flex-row">
          <p className="text-center text-sm text-muted-foreground sm:text-left">
            {state.checkedToday ? (
              <span className="text-progress">
                Hoy ya sumaste +1. Vuelve mañana para seguir avanzando.
              </span>
            ) : (
              <>
                Quedan{" "}
                <span className="font-semibold text-midpoint">
                  {hoursLeft} h {minutesLeft} min
                </span>
                . Si no marcas hoy, retrocederás a{" "}
                <span className="font-mono text-regress">
                  {signed(Math.max(-state.goal, state.value - 1))}
                </span>
                .
              </>
            )}
          </p>
          <CheckTodayButton
            habit={habit}
            state={state}
            today={today}
            size="xl"
            className="w-full sm:w-auto"
          />
        </div>
      </section>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Balance actual"
          value={`${signed(state.value)} / ${state.goal}`}
          tone={state.value > 0 ? "progress" : state.value < 0 ? "regress" : "midpoint"}
        />
        <Stat
          label="Días marcados"
          value={String(state.checkedDays)}
          icon={<CheckCircle2 className="h-4 w-4 text-progress" />}
        />
        <Stat
          label="Mejor racha"
          value={plural(state.bestStreak, "día", "días")}
          icon={<Trophy className="h-4 w-4 text-progress" />}
        />
        <Stat
          label="Días sin marcar"
          value={String(state.missedDays)}
          icon={<XCircle className="h-4 w-4 text-regress" />}
        />
      </section>

      {/* Two futures */}
      <section>
        <h2 className="text-xl font-bold sm:text-2xl">Dos futuros posibles</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Lo que pasa si sigues… y lo que pasa si lo dejas hoy.
        </p>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          <div className="min-w-0 rounded-2xl border border-progress/30 bg-progress/5 p-5 [overflow-wrap:anywhere] sm:p-6">
            <div className="flex items-center gap-2 text-progress">
              <Target className="h-5 w-5" />
              <h3 className="text-lg font-bold">Si continúas</h3>
            </div>
            {state.daysToIdentity === 0 ? (
              <p className="mt-3 text-sm">
                Ya eres <strong className="text-progress">"{habit.identity_label}"</strong>. Cada
                día marcado lo mantiene; cada día sin marcar te aleja.
              </p>
            ) : (
              <>
                <p className="mt-3 font-mono text-4xl font-bold text-progress">
                  {state.daysToIdentity}
                </p>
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
                Ya eres <strong className="text-regress">"{habit.counterpart_label}"</strong>. Marca
                hoy para empezar a volver.
              </p>
            ) : (
              <ul className="mt-3 space-y-3 text-sm">
                {state.daysToMidpointIfAbandoned > 0 && state.midpointDate && (
                  <li className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-midpoint" />
                    <span>
                      En{" "}
                      <strong className="font-mono">
                        {plural(state.daysToMidpointIfAbandoned, "día", "días")}
                      </strong>{" "}
                      ({formatDay(state.midpointDate)}) vuelves al{" "}
                      <strong className="text-midpoint">punto medio</strong>: todo lo ganado,
                      perdido.
                    </span>
                  </li>
                )}
                {state.counterpartDate && (
                  <li className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-regress" />
                    <span>
                      En{" "}
                      <strong className="font-mono">
                        {plural(state.daysToCounterpartIfAbandoned, "día", "días")}
                      </strong>{" "}
                      ({formatDay(state.counterpartDate)}) llegas a tu peor versión:{" "}
                      <strong className="text-regress">"{habit.counterpart_label}"</strong>.
                    </span>
                  </li>
                )}
              </ul>
            )}
            {habit.consequences && (
              <p className="mt-4 rounded-xl border border-regress/20 bg-background/50 p-3 text-sm italic text-muted-foreground">
                "{habit.consequences}"
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Chart */}
      <section className="min-w-0 overflow-hidden rounded-3xl border bg-card p-4 shadow-card sm:p-6">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <h2 className="text-xl font-bold">Evolución</h2>
            <p className="text-sm text-muted-foreground">
              Línea continua: tu historia. Punteadas: si sigues o si paras.
            </p>
          </div>
          <span className="font-mono text-xs text-muted-foreground">Meta ±{state.goal}</span>
        </div>
        <div data-no-swipe>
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
          <p className="mb-4 text-sm text-muted-foreground">
            Cada día cuenta: verde suma, rojo resta.
          </p>
          <HabitCalendar state={state} today={today} />
        </div>
        <div className="min-w-0 rounded-3xl border bg-card p-4 shadow-card sm:p-6">
          <h2 className="text-xl font-bold">Fases</h2>
          <PhaseLadder
            current={state.phase}
            identity={habit.identity_label}
            counterpart={habit.counterpart_label}
          />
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

function hasNestedOpenDialog(): boolean {
  return Boolean(
    document.querySelector(
      '[role="alertdialog"]:not([data-state="closed"]), [role="dialog"]:not([data-habit-detail-root="true"]):not([data-state="closed"])',
    ),
  );
}

export function HabitDetailDialog({ habit, open, onOpenChange }: DialogProps) {
  const titleId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { today, hoursLeft, minutesLeft } = useToday();
  const del = useDeleteHabit();

  const [mounted, setMounted] = useState(false);
  const [entered, setEntered] = useState(false);
  const [chartReady, setChartReady] = useState(false);

  const shouldOpen = open && Boolean(habit);

  const requestClose = useCallback(() => {
    onOpenChange(false);
  }, [onOpenChange]);

  useEffect(() => {
    if (shouldOpen) {
      setMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = 0;
        }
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
    const timer = window.setTimeout(() => {
      setMounted(false);
      setChartReady(false);
    }, 210);
    return () => window.clearTimeout(timer);
  }, [shouldOpen, habit?.id]);

  // Listen for native Android back close event + Escape key
  useEffect(() => {
    if (!shouldOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (!hasNestedOpenDialog()) {
        requestClose();
      }
    };

    const onNativeBackClose = () => {
      requestClose();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("balance:close-habit-detail", onNativeBackClose);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("balance:close-habit-detail", onNativeBackClose);
    };
  }, [shouldOpen, requestClose]);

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

  const risk = getHabitRiskInfo(state);
  const isWarning = risk.level === "warning";
  const isDanger = risk.level === "danger";
  const isAlert = isWarning || isDanger;

  const onDelete = async () => {
    try {
      requestClose();
      await del.mutateAsync(habit.id);
      toast("Hábito movido a la papelera", {
        description: "Puedes restablecerlo desde Papelera con todo su avance.",
      });
    } catch {
      toast.error("No se pudo eliminar.");
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-habit-detail-root="true"
      data-habit-detail-active={shouldOpen ? "true" : "false"}
      data-state={entered ? "open" : "closed"}
      style={{ backgroundColor: "var(--background)" }}
      className={cn(
        "fixed inset-0 z-40 flex flex-col bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform",
        entered ? "translate-x-0 opacity-100" : "translate-x-5 opacity-0",
      )}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-glow" />

      {/* Top Bar */}
      <header className="relative z-10 shrink-0 border-b border-border/60 bg-background">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={requestClose}
            className="inline-flex cursor-pointer touch-manipulation items-center gap-1.5 rounded-lg py-1.5 pr-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Mis hábitos</span>
          </button>

          <div className="flex shrink-0 items-center gap-2">
            <HabitFormDialog
              habit={habit}
              trigger={
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Editar hábito"
                  className="h-9 w-9"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              }
            />
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Eliminar hábito"
                  className="h-9 w-9"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Mover "{habit.name}" a la papelera?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Podrás restablecerlo más adelante con su fecha de inicio y días marcados desde
                    la papelera.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={onDelete}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Mover a papelera
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </header>

      {/* Full-Screen Scrollable Content */}
      <div
        ref={scrollRef}
        className="relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
      >
        <main className="mx-auto w-full max-w-5xl overflow-x-clip px-4 pb-20 pt-5 sm:px-6 sm:pt-7">
          {/* Original Hero Habit Header */}
          <section className="mb-6 flex items-start gap-3 sm:items-center sm:gap-4">
            <div
              className={cn(
                "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border sm:h-14 sm:w-14",
                state.value > 0 && !isAlert && "border-progress/30 bg-progress/10 text-progress",
                (state.value < 0 || isDanger) && "border-regress/50 bg-regress/15 text-regress",
                ((state.value === 0 && !isDanger) || isWarning) &&
                  "border-midpoint/50 bg-midpoint/15 text-midpoint",
              )}
            >
              <HabitIcon name={habit.icon} className="h-6 w-6 sm:h-7 sm:w-7" />
            </div>
            <div className="min-w-0 flex-1">
              <h1
                id={titleId}
                className="text-2xl font-extrabold [overflow-wrap:anywhere] min-[380px]:text-3xl sm:text-4xl"
              >
                {habit.name}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <span>Desde el {formatDay(habit.start_date, "d 'de' MMMM yyyy")}</span>
                {isDanger ? (
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-regress">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    {risk.missedStreak} días sin marcar
                  </span>
                ) : isWarning ? (
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-midpoint">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />1 día sin marcar
                  </span>
                ) : (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 font-mono font-semibold",
                      risk.recoveredToday ? "text-progress" : "text-foreground",
                    )}
                  >
                    <Flame
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        risk.recoveredToday ? "text-progress" : "text-midpoint",
                      )}
                    />
                    {state.currentStreak}
                  </span>
                )}
              </div>
            </div>
          </section>

          <HabitDetailBody
            habit={habit}
            state={state}
            today={today}
            hoursLeft={hoursLeft}
            minutesLeft={minutesLeft}
            chartReady={chartReady}
          />
        </main>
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
