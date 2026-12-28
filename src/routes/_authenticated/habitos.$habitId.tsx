import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, Flame, Pencil, Trash2 } from "lucide-react";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";
import { HabitDetailBody } from "@/components/habit/HabitDetailModal";
import { HabitFormDialog } from "@/components/habit/HabitFormDialog";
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
import { formatDay } from "@/lib/format";
import { computeHabitState, getHabitRiskInfo } from "@/lib/habit-engine";
import { HabitIcon } from "@/lib/habit-icons";
import { habitsQueryOptions, useDeleteHabit } from "@/lib/habits-api";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/habitos/$habitId")({
  loader: async ({ context, params }) => {
    let habits = await context.queryClient.ensureQueryData(habitsQueryOptions());
    if (!habits.some((h) => h.id === params.habitId)) {
      habits = await context.queryClient.fetchQuery(habitsQueryOptions());
    }
    if (!habits.some((h) => h.id === params.habitId)) {
      throw redirect({ to: "/habitos" });
    }
  },
  head: () => ({
    meta: [
      { title: "Evolución del hábito — Balance" },
      {
        name: "description",
        content: "Mira cómo avanza o retrocede tu hábito y las consecuencias de abandonarlo.",
      },
      { property: "og:title", content: "Evolución del hábito — Balance" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        property: "og:description",
        content: "Avance, retroceso, punto medio y consecuencias de abandonar tu hábito.",
      },
    ],
  }),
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

  useEffect(() => {
    if (!habit || !state) {
      void navigate({ to: "/habitos", replace: true });
    }
  }, [habit, state, navigate]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = App.addListener("backButton", () => {
      const nestedOpen = document.querySelector(
        '[role="alertdialog"]:not([data-state="closed"]), [role="dialog"]:not([data-state="closed"])',
      );
      if (nestedOpen) {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
        );
        return;
      }
      void navigate({ to: "/habitos" });
    });
    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [navigate]);

  if (!habit || !state) {
    return null;
  }

  const risk = getHabitRiskInfo(state);
  const isWarning = risk.level === "warning";
  const isDanger = risk.level === "danger";
  const isAlert = isWarning || isDanger;

  const onDelete = async () => {
    try {
      await navigate({ to: "/habitos" });
      await del.mutateAsync(habit.id);
      toast("Hábito movido a la papelera", {
        description: "Puedes restablecerlo desde Papelera con todo su avance.",
      });
    } catch {
      toast.error("No se pudo eliminar.");
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl overflow-x-clip px-4 pb-24 pt-5 sm:px-6 sm:pt-7">
      <Link
        to="/habitos"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4 shrink-0" /> Mis hábitos
      </Link>

      {/* Header */}
      <section className="mt-6 mb-6 grid grid-cols-[minmax(0,1fr)] items-start gap-4 min-[420px]:grid-cols-[minmax(0,1fr)_auto] min-[420px]:gap-3 sm:flex sm:flex-wrap sm:justify-between sm:gap-6">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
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
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold [overflow-wrap:anywhere] min-[380px]:text-3xl sm:text-4xl">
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
                <AlertDialogTitle>¿Mover "{habit.name}" a la papelera?</AlertDialogTitle>
                <AlertDialogDescription>
                  Podrás restablecerlo más adelante con su fecha de inicio y días marcados desde la
                  papelera.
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
      </section>

      <HabitDetailBody
        habit={habit}
        state={state}
        today={today}
        hoursLeft={hoursLeft}
        minutesLeft={minutesLeft}
      />
    </main>
  );
}
