import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Bell,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  Repeat,
  Target,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { MissionFormDialog, ObjectiveFormDialog } from "@/components/missions/MissionDialogs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { addDays, parseISODate, type ISODate } from "@/lib/habit-engine";
import {
  addMonths,
  EISENHOWER_META,
  EISENHOWER_ORDER,
  expandMissionsInRange,
  getMonthGridDates,
  getThreeDayDates,
  getWeekDates,
  REPEAT_LABELS,
  sortObjectivesByImportance,
  type CalendarViewMode,
  type EisenhowerQuadrant,
  type MissionOccurrence,
} from "@/lib/mission-engine";
import { syncNativeMissionReminders } from "@/lib/mission-reminders";
import {
  missionCompletionsQueryOptions,
  missionsQueryOptions,
  objectivesQueryOptions,
  useDeleteMission,
  useToggleMissionCompletion,
  type MissionRow,
} from "@/lib/missions-api";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/calendario")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(objectivesQueryOptions()),
      context.queryClient.ensureQueryData(missionsQueryOptions()),
      context.queryClient.ensureQueryData(missionCompletionsQueryOptions()),
    ]),
  head: () => ({
    meta: [
      { title: "Calendario — Balance" },
      {
        name: "description",
        content: "Visualiza tus misiones pendientes por mes, semana o 3 días ordenadas según la matriz Eisenhower.",
      },
      { property: "og:title", content: "Calendario — Balance" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  pendingComponent: () => (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="h-40 animate-pulse rounded-2xl bg-card" />
    </main>
  ),
  component: CalendarView,
});

const WEEKDAYS_SHORT = ["L", "M", "X", "J", "V", "S", "D"] as const;

function formatUTC(iso: ISODate, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("es-MX", { ...options, timeZone: "UTC" }).format(
    new Date(parseISODate(iso)),
  );
}

export function CalendarView() {
  const { data: objectives } = useSuspenseQuery(objectivesQueryOptions());
  const { data: missions } = useSuspenseQuery(missionsQueryOptions());
  const { data: completions } = useSuspenseQuery(missionCompletionsQueryOptions());
  const { today } = useToday();

  const toggleCompletion = useToggleMissionCompletion();
  const deleteMission = useDeleteMission();

  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  const [anchorDate, setAnchorDate] = useState<ISODate>(() => today);
  const [selectedDate, setSelectedDate] = useState<ISODate>(() => today);
  const [quadrantFilter, setQuadrantFilter] = useState<EisenhowerQuadrant | "all">("all");
  const [objectiveFilter, setObjectiveFilter] = useState<string>("all");

  const [missionDialogOpen, setMissionDialogOpen] = useState(false);
  const [objectiveDialogOpen, setObjectiveDialogOpen] = useState(false);
  const [editingMission, setEditingMission] = useState<MissionRow | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const dayDetailRef = useRef<HTMLElement>(null);

  useEffect(() => {
    void syncNativeMissionReminders(missions, objectives, completions);
  }, [missions, objectives, completions]);

  const sortedObjectives = useMemo(
    () => sortObjectivesByImportance(objectives),
    [objectives],
  );

  const monthInfo = useMemo(() => getMonthGridDates(anchorDate), [anchorDate]);
  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);
  const threeDayDates = useMemo(() => getThreeDayDates(anchorDate), [anchorDate]);

  const visibleDates = useMemo(() => {
    if (viewMode === "month") return monthInfo.dates;
    if (viewMode === "week") return weekDates;
    return threeDayDates;
  }, [viewMode, monthInfo.dates, weekDates, threeDayDates]);

  const rangeStart = visibleDates[0] ?? anchorDate;
  const rangeEnd = visibleDates[visibleDates.length - 1] ?? anchorDate;

  const occurrencesByDate = useMemo(
    () =>
      expandMissionsInRange({
        objectives,
        missions,
        completions,
        startDate: rangeStart <= selectedDate ? rangeStart : selectedDate,
        endDate: rangeEnd >= selectedDate ? rangeEnd : selectedDate,
        quadrantFilter,
        objectiveFilter,
      }),
    [objectives, missions, completions, rangeStart, rangeEnd, selectedDate, quadrantFilter, objectiveFilter],
  );

  const selectedDayItems = useMemo(
    () => occurrencesByDate.get(selectedDate) ?? [],
    [occurrencesByDate, selectedDate],
  );

  const selectedPendingCount = useMemo(
    () => selectedDayItems.filter((item) => !item.completed).length,
    [selectedDayItems],
  );

  const periodTitle = useMemo(() => {
    if (viewMode === "month") {
      return formatUTC(anchorDate, { month: "long", year: "numeric" });
    }
    const first = visibleDates[0] ?? anchorDate;
    const last = visibleDates[visibleDates.length - 1] ?? anchorDate;
    return `${formatUTC(first, { day: "numeric", month: "short" })} – ${formatUTC(last, {
      day: "numeric",
      month: "short",
    })}`;
  }, [viewMode, anchorDate, visibleDates]);

  const stepPeriod = (dir: -1 | 1) => {
    if (viewMode === "month") {
      setAnchorDate((prev) => addMonths(prev, dir));
    } else if (viewMode === "week") {
      setAnchorDate((prev) => addDays(prev, dir * 7));
    } else {
      setAnchorDate((prev) => addDays(prev, dir * 3));
    }
  };

  const handleSelectDay = (date: ISODate) => {
    setSelectedDate(date);
    dayDetailRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const handleOpenNewMission = () => {
    if (objectives.length === 0) {
      setObjectiveDialogOpen(true);
      return;
    }
    setEditingMission(null);
    setMissionDialogOpen(true);
  };

  const handleToggleItem = async (item: MissionOccurrence) => {
    try {
      await toggleCompletion.mutateAsync({
        mission: item.mission,
        date: item.date,
        currentlyCompleted: item.completed,
      });
    } catch {
      toast.error("No se pudo actualizar la misión.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    try {
      await deleteMission.mutateAsync(id);
      toast.success("Misión eliminada.");
    } catch {
      toast.error("No se pudo eliminar la misión.");
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-muted-foreground">
            <CalendarDays className="h-3.5 w-3.5 text-progress" /> Calendario
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Agenda por importancia
          </h1>
        </div>

        <Button type="button" variant="hero" size="sm" onClick={handleOpenNewMission}>
          <Plus className="h-4 w-4" />
          {objectives.length === 0 ? "Crear objetivo primero" : "Nueva misión"}
        </Button>
      </div>

      {/* Controls & Filters */}
      <section className="mt-5 space-y-3 rounded-2xl border bg-card p-3.5 shadow-card sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* View Mode Switcher */}
          <div className="flex rounded-xl border bg-muted/60 p-1">
            {(
              [
                { key: "month", label: "Mes" },
                { key: "week", label: "Semana" },
                { key: "three_days", label: "3 días" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setViewMode(opt.key)}
                className={cn(
                  "touch-manipulation rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  viewMode === opt.key
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Date Navigation */}
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label="Periodo anterior"
              onClick={() => stepPeriod(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs"
              onClick={() => {
                setAnchorDate(today);
                setSelectedDate(today);
              }}
            >
              Hoy
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label="Periodo siguiente"
              onClick={() => stepPeriod(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <p className="text-sm font-bold capitalize text-foreground">{periodTitle}</p>

        {/* Objective & Eisenhower Filters */}
        <div className="grid gap-2.5 sm:grid-cols-[minmax(0,220px)_1fr] sm:items-center">
          <Select value={objectiveFilter} onValueChange={setObjectiveFilter}>
            <SelectTrigger className="h-9 w-full min-w-0 text-xs sm:text-sm">
              <SelectValue placeholder="Todos los objetivos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los objetivos</SelectItem>
              {sortedObjectives.map((obj) => (
                <SelectItem key={obj.id} value={obj.id}>
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: obj.color }}
                    />
                    <span className="truncate">{obj.title}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex gap-1.5 overflow-x-auto pb-0.5" data-no-swipe>
            <button
              type="button"
              onClick={() => setQuadrantFilter("all")}
              className={cn(
                "shrink-0 touch-manipulation rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                quadrantFilter === "all"
                  ? "border-foreground/40 bg-foreground text-background"
                  : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
              )}
            >
              Todas
            </button>
            {EISENHOWER_ORDER.map((q) => {
              const meta = EISENHOWER_META[q];
              const active = quadrantFilter === q;
              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuadrantFilter(q)}
                  className={cn(
                    "inline-flex shrink-0 touch-manipulation items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                    active
                      ? meta.badgeClass
                      : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", meta.dotClass)} />
                  {meta.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Calendar Grid */}
      <section className="mt-4 rounded-2xl border bg-card p-2.5 shadow-card sm:p-4">
        {viewMode === "month" && (
          <>
            <div className="mb-1.5 grid grid-cols-7 gap-1 text-center font-mono text-[11px] font-semibold text-muted-foreground">
              {WEEKDAYS_SHORT.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthInfo.dates.map((date) => {
                const items = occurrencesByDate.get(date) ?? [];
                const pending = items.filter((i) => !i.completed);
                const doneCount = items.length - pending.length;
                const isToday = date === today;
                const isSelected = date === selectedDate;
                const inMonth =
                  date >= monthInfo.monthStart && date <= monthInfo.monthEnd;
                const dayNum = Number(date.slice(8, 10));

                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => handleSelectDay(date)}
                    className={cn(
                      "flex min-h-[76px] min-w-0 flex-col items-stretch rounded-xl border p-1 text-left transition-colors sm:min-h-[96px] sm:p-1.5",
                      isSelected
                        ? "border-progress bg-progress/10 ring-1 ring-progress/40"
                        : isToday
                          ? "border-midpoint/60 bg-midpoint/5"
                          : "border-border/50 bg-background/40 hover:bg-muted/40",
                      !inMonth && "opacity-40",
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={cn(
                          "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-[11px] font-bold",
                          isToday && "bg-midpoint text-midpoint-foreground",
                        )}
                      >
                        {dayNum}
                      </span>
                      {pending.length > 0 ? (
                        <span className="rounded-full bg-muted px-1 font-mono text-[9px] font-semibold text-foreground">
                          {pending.length}
                        </span>
                      ) : doneCount > 0 ? (
                        <Check className="h-3 w-3 shrink-0 text-progress" />
                      ) : null}
                    </div>

                    <div className="mt-1 space-y-0.5 overflow-hidden">
                      {pending.slice(0, 2).map((occ) => {
                        const qMeta = EISENHOWER_META[occ.quadrant];
                        return (
                          <div
                            key={`${occ.mission.id}-${occ.date}`}
                            className="flex min-w-0 items-center gap-1 rounded px-1 py-0.5 text-[10px] leading-tight bg-muted/70"
                          >
                            <span
                              className={cn("h-1.5 w-1.5 shrink-0 rounded-full", qMeta.dotClass)}
                            />
                            <span className="truncate text-foreground">{occ.mission.title}</span>
                          </div>
                        );
                      })}
                      {pending.length > 2 && (
                        <p className="px-0.5 font-mono text-[9px] text-muted-foreground">
                          +{pending.length - 2} más
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {viewMode === "week" && (
          <div className="grid gap-2 md:grid-cols-7">
            {weekDates.map((date) => {
              const items = occurrencesByDate.get(date) ?? [];
              const pending = items.filter((i) => !i.completed);
              const doneCount = items.length - pending.length;
              const isToday = date === today;
              const isSelected = date === selectedDate;
              const weekdayLabel = formatUTC(date, { weekday: "short" });
              const dayNum = Number(date.slice(8, 10));

              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => handleSelectDay(date)}
                  className={cn(
                    "flex min-w-0 flex-col rounded-xl border p-2.5 text-left transition-colors",
                    isSelected
                      ? "border-progress bg-progress/10 ring-1 ring-progress/40"
                      : isToday
                        ? "border-midpoint/60 bg-midpoint/5"
                        : "border-border/60 bg-background/40 hover:bg-muted/40",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold capitalize">
                      {weekdayLabel} <span className="font-mono">{dayNum}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {pending.length > 0 && (
                        <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                          {pending.length} pend.
                        </span>
                      )}
                      {doneCount > 0 && (
                        <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-progress">
                          <Check className="h-3 w-3" />
                          {doneCount}
                        </span>
                      )}
                    </div>
                  </div>

                  {pending.length > 0 ? (
                    <ul className="mt-2 space-y-1">
                      {pending.slice(0, 4).map((occ) => (
                        <li
                          key={`${occ.mission.id}-${occ.date}`}
                          className="flex min-w-0 items-center gap-1.5 rounded-lg bg-muted/60 px-2 py-1 text-xs"
                        >
                          <span
                            className={cn(
                              "h-2 w-2 shrink-0 rounded-full",
                              EISENHOWER_META[occ.quadrant].dotClass,
                            )}
                          />
                          <span className="min-w-0 flex-1 truncate">{occ.mission.title}</span>
                          {occ.mission.due_time && (
                            <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                              {occ.mission.due_time}
                            </span>
                          )}
                        </li>
                      ))}
                      {pending.length > 4 && (
                        <li className="font-mono text-[10px] text-muted-foreground">
                          +{pending.length - 4} más
                        </li>
                      )}
                    </ul>
                  ) : (
                    <p className="mt-2 text-[11px] text-muted-foreground">Sin pendientes</p>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {viewMode === "three_days" && (
          <div className="grid grid-cols-3 gap-2">
            {threeDayDates.map((date) => {
              const items = occurrencesByDate.get(date) ?? [];
              const pending = items.filter((i) => !i.completed);
              const doneCount = items.length - pending.length;
              const isToday = date === today;
              const isSelected = date === selectedDate;

              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => handleSelectDay(date)}
                  className={cn(
                    "flex min-h-[170px] min-w-0 flex-col rounded-xl border p-2 text-left transition-colors sm:p-3",
                    isSelected
                      ? "border-progress bg-progress/10 ring-1 ring-progress/40"
                      : isToday
                        ? "border-midpoint/60 bg-midpoint/5"
                        : "border-border/60 bg-background/40 hover:bg-muted/40",
                  )}
                >
                  <div className="flex flex-col gap-0.5 border-b border-border/50 pb-1.5">
                    <span className="text-xs font-bold capitalize">
                      {formatUTC(date, { weekday: "short", day: "numeric" })}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {pending.length} pend. · {doneCount} hechas
                    </span>
                  </div>

                  <div className="mt-2 space-y-1.5">
                    {pending.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">Libre</p>
                    ) : (
                      pending.map((occ) => (
                        <div
                          key={`${occ.mission.id}-${occ.date}`}
                          className="rounded-lg border border-border/60 bg-muted/50 px-1.5 py-1"
                        >
                          <div className="flex items-center gap-1">
                            <span
                              className={cn(
                                "h-1.5 w-1.5 shrink-0 rounded-full",
                                EISENHOWER_META[occ.quadrant].dotClass,
                              )}
                            />
                            <span className="font-mono text-[9px] font-bold text-muted-foreground">
                              {EISENHOWER_META[occ.quadrant].code}
                            </span>
                            {occ.mission.due_time && (
                              <span className="ml-auto font-mono text-[9px] text-muted-foreground">
                                {occ.mission.due_time}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug">
                            {occ.mission.title}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Selected Day Details */}
      <section ref={dayDetailRef} className="mt-5 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold capitalize">
                {formatUTC(selectedDate, { weekday: "long", day: "numeric", month: "long" })}
              </h2>
              {selectedDate === today && (
                <Badge variant="outline" className="border-midpoint/50 bg-midpoint/15 text-midpoint">
                  Hoy
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {selectedPendingCount} pendientes · {selectedDayItems.length - selectedPendingCount} realizadas
            </p>
          </div>

          <Button type="button" variant="progress" size="sm" onClick={handleOpenNewMission}>
            <Plus className="h-4 w-4" />
            Agregar misión
          </Button>
        </div>

        {objectives.length === 0 ? (
          <div className="py-6 text-center">
            <Target className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-2 text-sm font-semibold">Crea primero un objetivo</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Cada misión pertenece a un objetivo con prioridad en la matriz Eisenhower.
            </p>
            <Button
              type="button"
              variant="hero"
              size="sm"
              className="mt-4"
              onClick={() => setObjectiveDialogOpen(true)}
            >
              <Plus className="h-4 w-4" />
              Nuevo objetivo
            </Button>
          </div>
        ) : selectedDayItems.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No hay misiones programadas para este día con los filtros actuales.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border/70">
            {selectedDayItems.map((item) => {
              const qMeta = EISENHOWER_META[item.quadrant];
              return (
                <li
                  key={`${item.mission.id}-${item.date}`}
                  className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <button
                      type="button"
                      disabled={toggleCompletion.isPending}
                      onClick={() => void handleToggleItem(item)}
                      aria-label={
                        item.completed ? "Marcar como pendiente" : "Marcar como realizada"
                      }
                      className={cn(
                        "mt-0.5 flex h-6 w-6 shrink-0 touch-manipulation items-center justify-center rounded-full border-2 transition-colors",
                        item.completed
                          ? "border-progress bg-progress text-progress-foreground"
                          : "border-muted-foreground/50 hover:border-progress",
                      )}
                    >
                      {item.completed && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-sm font-semibold leading-snug",
                          item.completed && "text-muted-foreground line-through",
                        )}
                      >
                        {item.mission.title}
                      </p>

                      {item.mission.description && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {item.mission.description}
                        </p>
                      )}

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {item.objective && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px] font-medium">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: item.objective.color }}
                            />
                            {item.objective.title}
                          </span>
                        )}
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold",
                            qMeta.badgeClass,
                          )}
                        >
                          {qMeta.code} · {qMeta.label}
                        </span>
                        {item.mission.due_time && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            {item.mission.due_time}
                          </span>
                        )}
                        {item.isRepeating && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-progress">
                            <Repeat className="h-3 w-3" />
                            {REPEAT_LABELS[item.mission.repeat_rule as keyof typeof REPEAT_LABELS] ??
                              "Repetitiva"}
                          </span>
                        )}
                        {item.mission.reminder_enabled && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-midpoint">
                            <Bell className="h-3 w-3" />
                            Aviso
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Editar misión"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setEditingMission(item.mission);
                        setMissionDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Eliminar misión"
                      className="h-8 w-8 text-muted-foreground hover:text-regress"
                      onClick={() => setConfirmDeleteId(item.mission.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ObjectiveFormDialog
        open={objectiveDialogOpen}
        onOpenChange={setObjectiveDialogOpen}
      />

      <MissionFormDialog
        open={missionDialogOpen}
        onOpenChange={setMissionDialogOpen}
        objectives={sortedObjectives}
        mission={editingMission}
        defaultObjectiveId={objectiveFilter !== "all" ? objectiveFilter : null}
        defaultDate={selectedDate}
      />

      <AlertDialog
        open={Boolean(confirmDeleteId)}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar misión?</AlertDialogTitle>
            <AlertDialogDescription>
              Si es repetitiva se borrarán todas sus ocurrencias futuras y sus recordatorios.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}