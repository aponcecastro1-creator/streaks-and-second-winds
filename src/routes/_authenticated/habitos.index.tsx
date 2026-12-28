import { Capacitor } from "@capacitor/core";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import { Bell, Clock, LayoutGrid, List, Plus, Scale, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { HabitDetailDialog } from "@/components/habit/HabitDetailModal";
import { HabitFormDialog } from "@/components/habit/HabitFormDialog";
import { HabitList } from "@/components/habit/HabitList";
import { HabitTrashDialog } from "@/components/habit/HabitTrashDialog";
import { TugTrack } from "@/components/habit/TugTrack";
import { Button } from "@/components/ui/button";
import { computeHabitState } from "@/lib/habit-engine";
import {
  applyHabitOrder,
  filterHabits,
  mergeVisibleHabitOrder,
  readHabitOrder,
  saveHabitOrder,
  type HabitFilter,
} from "@/lib/habit-list";
import {
  isNotificationPermissionGranted,
  requestFriendlyNotificationPermission,
} from "@/lib/habit-reminders";
import { habitsQueryOptions, habitTrashQueryOptions } from "@/lib/habits-api";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

const HABIT_VIEW_KEY = "balance:habit-view";

export const Route = createFileRoute("/_authenticated/habitos/")({
  validateSearch: (search: Record<string, unknown>): { evolucion?: string | undefined } => ({
    evolucion:
      typeof search["evolucion"] === "string" && search["evolucion"].trim().length > 0
        ? search["evolucion"]
        : undefined,
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(habitsQueryOptions()),
  head: () => ({
    meta: [
      { title: "Mis hábitos — Balance" },
      {
        name: "description",
        content: "Marca tus hábitos de hoy y mira hacia dónde se inclina cada balanza.",
      },
      { property: "og:title", content: "Mis hábitos — Balance" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        property: "og:description",
        content: "Marca tus hábitos de hoy y mira hacia dónde se inclina cada balanza.",
      },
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
  const { data: trash = [] } = useQuery(habitTrashQueryOptions());
  const { today, hoursLeft, minutesLeft } = useToday();
  const location = useLocation();
  const navigate = useNavigate();

  const userId = habits[0]?.user_id ?? null;

  const [compact, setCompact] = useState(false);
  const [filter, setFilter] = useState<HabitFilter>("all");
  const [orderIds, setOrderIds] = useState<string[]>(() => (userId ? readHabitOrder(userId) : []));
  const [lastDetailId, setLastDetailId] = useState<string | null>(null);
  const [notifAllowed, setNotifAllowed] = useState(true);
  const [notifPromptDismissed, setNotifPromptDismissed] = useState(false);

  useEffect(() => {
    try {
      setCompact(window.localStorage.getItem(HABIT_VIEW_KEY) === "compact");
    } catch {
      // The view toggle still works when storage is unavailable.
    }
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const refresh = () => {
      void isNotificationPermissionGranted().then(setNotifAllowed);
    };
    refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => {
    if (userId) {
      setOrderIds(readHabitOrder(userId));
    }
  }, [userId]);

  const evolucionId = useMemo(() => {
    const raw = (location.search as Record<string, unknown> | undefined)?.evolucion;
    if (typeof raw === "string" && raw.trim().length > 0) return raw;
    if (typeof location.searchStr === "string" && location.searchStr.length > 0) {
      const value = new URLSearchParams(location.searchStr).get("evolucion");
      if (value && value.trim().length > 0) return value;
    }
    return null;
  }, [location.search, location.searchStr]);

  useEffect(() => {
    if (evolucionId) {
      setLastDetailId(evolucionId);
    }
  }, [evolucionId]);

  const statesById = useMemo(
    () =>
      new Map(
        habits.map(
          (habit) =>
            [
              habit.id,
              computeHabitState({
                startDate: habit.start_date,
                goalDays: habit.goal_days,
                checkDates: habit.habit_checks.map((check) => check.check_date),
                today,
              }),
            ] as const,
        ),
      ),
    [habits, today],
  );

  const orderedHabits = useMemo(() => applyHabitOrder(habits, orderIds), [habits, orderIds]);

  const summary = useMemo(() => {
    const states = Array.from(statesById.values());
    return {
      pending: states.filter((state) => !state.checkedToday).length,
      established: states.filter((state) => state.phase.key === "established").length,
    };
  }, [statesById]);

  const visibleHabits = useMemo(
    () =>
      filterHabits(
        orderedHabits,
        filter,
        (habit) => statesById.get(habit.id)?.phase.key === "established",
      ),
    [orderedHabits, filter, statesById],
  );

  const handleReorder = useCallback(
    (nextVisibleIds: string[]) => {
      const currentFullIds = orderedHabits.map((habit) => habit.id);
      const nextFullIds =
        filter === "all" ? nextVisibleIds : mergeVisibleHabitOrder(currentFullIds, nextVisibleIds);
      setOrderIds(nextFullIds);
      if (userId) {
        saveHabitOrder(userId, nextFullIds);
      }
    },
    [filter, orderedHabits, userId],
  );

  const activeDetailId = evolucionId ?? lastDetailId;
  const detailHabit = useMemo(
    () => (activeDetailId ? (habits.find((h) => h.id === activeDetailId) ?? null) : null),
    [habits, activeDetailId],
  );
  const detailOpen = Boolean(evolucionId && detailHabit);

  const openDetail = (habitId: string) => {
    setLastDetailId(habitId);
    void navigate({ to: "/habitos", search: { evolucion: habitId } });
  };

  const handleDetailOpenChange = (open: boolean) => {
    if (!open && evolucionId) {
      void navigate({ to: "/habitos", search: {}, replace: true });
    }
  };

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

  return (
    <div className="relative flex min-h-full flex-col">
      <main className="mx-auto w-full max-w-5xl flex-1 overflow-x-clip px-4 pb-24 pt-5 sm:px-6 sm:pt-7">
        <h1 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight sm:text-2xl">
          <Scale className="h-5 w-5 shrink-0 text-progress sm:h-6 sm:w-6" />
          <span className="truncate">Tus hábitos</span>
        </h1>

        {Capacitor.isNativePlatform() && !notifAllowed && !notifPromptDismissed && habits.length > 0 && (
          <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-midpoint/40 bg-card/80 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Bell className="mt-0.5 h-4 w-4 shrink-0 text-midpoint" />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Activa las notificaciones para recibir tus recordatorios diarios y el aviso nocturno
                de las 10 PM si te falta algún hábito.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  void requestFriendlyNotificationPermission().then(setNotifAllowed)
                }
                className="h-8 text-xs"
              >
                Activar
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setNotifPromptDismissed(true)}
                className="h-8 text-xs text-muted-foreground"
              >
                Luego
              </Button>
            </div>
          </div>
        )}

        {habits.length > 0 && (
          <div
            className={cn(
              "mt-3 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs",
              summary.pending > 0
                ? "border-midpoint/40 bg-midpoint/5"
                : "border-progress/40 bg-progress/5",
            )}
          >
            <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-muted-foreground">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              {hoursLeft} h {minutesLeft} min
            </span>
            {summary.pending > 0 ? (
              <span className="truncate font-semibold text-midpoint">
                {summary.pending} sin marcar
              </span>
            ) : (
              <span className="truncate font-semibold text-progress">¡Todo marcado hoy!</span>
            )}
          </div>
        )}

        {habits.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed bg-card/50 p-8 text-center sm:p-12">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-midpoint/10 text-midpoint">
              <Scale className="h-7 w-7" />
            </div>
            <h2 className="mt-5 text-2xl font-bold">Crea tu primera balanza</h2>
            <p className="mx-auto mt-2 max-w-md text-muted-foreground">
              Por ejemplo: 64 días practicando guitarra para saber tocar un instrumento… o 64 días
              sin practicar para convertirte en alguien sin talento musical.
            </p>
            <div className="mx-auto mt-8 max-w-lg rounded-2xl border bg-card p-5 text-left">
              <TugTrack
                value={0}
                goal={64}
                identityLabel="Saber tocar un instrumento"
                counterpartLabel="Sin talento musical"
                pending
              />
            </div>
            {trash.length > 0 && (
              <div className="mt-6 flex justify-center">
                <HabitTrashDialog
                  trigger={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Papelera (${trash.length})`}
                      className="gap-1.5"
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                      <span>Papelera</span>
                      <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                        {trash.length}
                      </span>
                    </Button>
                  }
                />
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
              <div
                role="group"
                aria-label="Filtrar hábitos"
                className="grid w-full grid-cols-3 gap-1 rounded-lg border bg-card p-1 sm:w-auto"
              >
                {filters.map((item) => (
                  <Button
                    key={item.key}
                    type="button"
                    variant={filter === item.key ? "secondary" : "ghost"}
                    size="sm"
                    className="min-w-0 gap-1 px-1.5 text-xs sm:px-3 sm:text-sm"
                    aria-pressed={filter === item.key}
                    onClick={() => setFilter(item.key)}
                  >
                    {item.label}{" "}
                    <span className="font-mono text-muted-foreground">{item.count}</span>
                  </Button>
                ))}
              </div>

              <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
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

                <HabitTrashDialog
                  trigger={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={trash.length > 0 ? `Papelera (${trash.length})` : "Papelera"}
                      className="shrink-0 gap-1.5"
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                      <span>Papelera</span>
                      {trash.length > 0 && (
                        <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                          {trash.length}
                        </span>
                      )}
                    </Button>
                  }
                />
              </div>
            </div>

            {visibleHabits.length > 1 && (
              <p className="mt-3 text-xs text-muted-foreground">
                Mantén presionado un hábito para arrastrarlo y ordenarlo a tu gusto.
              </p>
            )}

            {visibleHabits.length > 0 ? (
              <HabitList
                habits={visibleHabits}
                statesById={statesById}
                today={today}
                compact={compact}
                onOpenDetail={openDetail}
                onReorder={handleReorder}
              />
            ) : (
              <div className="py-12 text-center" role="status">
                <p className="font-semibold">
                  {filter === "established"
                    ? "Aún no hay hábitos establecidos"
                    : "Todos tus hábitos están establecidos"}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {filter === "established"
                    ? "Cada día marcado te acerca a tu Mejor versión."
                    : "Sigue marcándolos para mantener tu Mejor versión."}
                </p>
              </div>
            )}
          </>
        )}
      </main>

      {/* Floating Bottom-Right Add Habit FAB */}
      <div className="pointer-events-none sticky bottom-4 z-30 flex justify-end px-4 pb-2 sm:px-6">
        <HabitFormDialog
          trigger={
            <Button
              type="button"
              variant="hero"
              size="icon"
              aria-label="Nuevo hábito"
              className="pointer-events-auto h-14 w-14 rounded-full shadow-lg"
            >
              <Plus className="h-6 w-6" />
            </Button>
          }
        />
      </div>

      <HabitDetailDialog
        habit={detailHabit}
        open={detailOpen}
        onOpenChange={handleDetailOpenChange}
      />
    </div>
  );
}