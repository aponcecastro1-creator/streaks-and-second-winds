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
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { MissionFormDialog } from "@/components/missions/MissionDialogs";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  isSpontaneousObjective,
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
  useEnsureSpontaneousObjective,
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
        content: "Visualiza tus tareas pendientes por mes, semana o 3 días ordenadas según la matriz Eisenhower.",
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
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const HOUR_HEIGHT = 52;

function formatUTC(iso: ISODate, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("es-MX", { ...options, timeZone: "UTC" }).format(
    new Date(parseISODate(iso)),
  );
}

function parseTimeMinutes(dueTime: string | null): number | null {
  if (!dueTime) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(dueTime.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function CalendarView() {
  const { data: objectives } = useSuspenseQuery(objectivesQueryOptions());
  const { data: missions } = useSuspenseQuery(missionsQueryOptions());
  const { data: completions } = useSuspenseQuery(missionCompletionsQueryOptions());
  const { today } = useToday();

  useEnsureSpontaneousObjective(objectives);

  const toggleCompletion = useToggleMissionCompletion();
  const deleteMission = useDeleteMission();

  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  const [anchorDate, setAnchorDate] = useState<ISODate>(() => today);
  const [selectedDate, setSelectedDate] = useState<ISODate>(() => today);
  const [quadrantFilter, setQuadrantFilter] = useState<EisenhowerQuadrant | "all">("all");
  const [objectiveFilter, setObjectiveFilter] = useState<string>("all");

  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [missionDialogOpen, setMissionDialogOpen] = useState(false);
  const [editingMission, setEditingMission] = useState<MissionRow | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const returnToDayModalRef = useRef(false);

  const timelineScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void syncNativeMissionReminders(missions, objectives, completions);
  }, [missions, objectives, completions]);

  useEffect(() => {
    if (viewMode === "week" || viewMode === "three_days") {
      const id = requestAnimationFrame(() => {
        timelineScrollRef.current?.scrollTo({ top: 7 * HOUR_HEIGHT, behavior: "auto" });
      });
      return () => cancelAnimationFrame(id);
    }
  }, [viewMode]);

  const sortedObjectives = useMemo(
    () => sortObjectivesByImportance(objectives),
    [objectives],
  );

  const spontaneousObjective = useMemo(
    () => sortedObjectives.find((o) => isSpontaneousObjective(o)) ?? null,
    [sortedObjectives],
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
      return formatUTC(anchorDate, { month: "long", year: "numeric" }).replace(/\s+de\s+/gi, " ");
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

  const handleOpenDayModal = (date: ISODate) => {
    setSelectedDate(date);
    setDayModalOpen(true);
  };

  const handleOpenNewTask = () => {
    returnToDayModalRef.current = dayModalOpen;
    setDayModalOpen(false);
    setEditingMission(null);
    setMissionDialogOpen(true);
  };

  const handleOpenEditTask = (mission: MissionRow) => {
    returnToDayModalRef.current = dayModalOpen;
    setDayModalOpen(false);
    setEditingMission(mission);
    setMissionDialogOpen(true);
  };

  const handleMissionDialogOpenChange = (nextOpen: boolean) => {
    setMissionDialogOpen(nextOpen);
    if (!nextOpen && returnToDayModalRef.current) {
      returnToDayModalRef.current = false;
      setDayModalOpen(true);
    }
  };

  const handleToggleItem = async (item: MissionOccurrence) => {
    try {
      await toggleCompletion.mutateAsync({
        mission: item.mission,
        date: item.date,
        currentlyCompleted: item.completed,
      });
    } catch {
      toast.error("No se pudo actualizar la tarea.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    try {
      await deleteMission.mutateAsync(id);
      toast.success("Tarea eliminada.");
    } catch {
      toast.error("No se pudo eliminar la tarea.");
    }
  };

  const isTimelineView = viewMode === "week" || viewMode === "three_days";
  const timelineDates = viewMode === "week" ? weekDates : threeDayDates;

  const nowDate = new Date();
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  return (
    <main
      className={cn(
        "mx-auto flex w-full max-w-5xl flex-col px-2.5 sm:px-6",
        isTimelineView ? "h-full overflow-hidden pb-3 pt-4 sm:pt-6" : "pb-24 pt-5 sm:pt-7",
      )}
    >
      <div className="shrink-0 px-1 sm:px-0">
        <h1 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight sm:text-2xl">
          <CalendarDays className="h-5 w-5 shrink-0 text-progress sm:h-6 sm:w-6" />
          <span className="min-w-0 truncate whitespace-nowrap capitalize">{periodTitle}</span>
        </h1>
      </div>

      {/* Controls & Filters */}
      <section className="mt-3 shrink-0 space-y-2.5 rounded-2xl border bg-card p-3 shadow-card sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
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
                  "touch-manipulation rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors sm:px-3 sm:py-1.5",
                  viewMode === opt.key
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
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

        <div className="grid gap-2 sm:grid-cols-[minmax(0,220px)_1fr] sm:items-center">
          <Select value={objectiveFilter} onValueChange={setObjectiveFilter}>
            <SelectTrigger className="h-8 w-full min-w-0 text-xs sm:h-9 sm:text-sm">
              <SelectValue placeholder="Todas las misiones" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las misiones</SelectItem>
              {sortedObjectives.map((obj) => (
                <SelectItem key={obj.id} value={obj.id}>
                  <span className="inline-flex items-center gap-2">
                    {isSpontaneousObjective(obj) ? (
                      <Sparkles className="h-3 w-3 shrink-0 text-midpoint" />
                    ) : (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: obj.color }}
                      />
                    )}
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

      {/* Calendar View */}
      <section
        className={cn(
          "mt-3 rounded-2xl border bg-card shadow-card",
          isTimelineView
            ? "flex min-h-0 flex-1 flex-col overflow-hidden p-2 sm:p-3"
            : "p-1.5 sm:p-3",
        )}
      >
        {viewMode === "month" && (
          <>
            <div className="mb-1 grid grid-cols-7 gap-0.5 text-center font-mono text-[11px] font-semibold text-muted-foreground">
              {WEEKDAYS_SHORT.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
              {monthInfo.dates.map((date) => {
                const items = occurrencesByDate.get(date) ?? [];
                const pending = items.filter((i) => !i.completed);
                const doneCount = items.length - pending.length;
                const isToday = date === today;
                const isSelected = date === selectedDate && dayModalOpen;
                const inMonth = date >= monthInfo.monthStart && date <= monthInfo.monthEnd;
                const dayNum = Number(date.slice(8, 10));

                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => handleOpenDayModal(date)}
                    className={cn(
                      "flex min-h-[92px] min-w-0 flex-col items-stretch overflow-hidden rounded-lg border p-0.5 text-left transition-colors sm:min-h-[112px] sm:rounded-xl sm:p-1",
                      isSelected
                        ? "border-progress bg-progress/10 ring-1 ring-progress/40"
                        : isToday
                          ? "border-midpoint/60 bg-midpoint/5"
                          : "border-border/50 bg-background/40 hover:bg-muted/40",
                      !inMonth && "opacity-40",
                    )}
                  >
                    <div className="flex items-center justify-between gap-0.5 px-0.5">
                      <span
                        className={cn(
                          "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-[11px] font-bold",
                          isToday && "bg-midpoint text-midpoint-foreground",
                        )}
                      >
                        {dayNum}
                      </span>
                      {pending.length > 0 ? (
                        <span className="font-mono text-[9px] font-semibold text-muted-foreground">
                          {pending.length}
                        </span>
                      ) : doneCount > 0 ? (
                        <Check className="h-3 w-3 shrink-0 text-progress" />
                      ) : null}
                    </div>

                    <div className="mt-0.5 space-y-0.5 overflow-hidden">
                      {pending.slice(0, 4).map((occ) => {
                        const qMeta = EISENHOWER_META[occ.quadrant];
                        const barColor = occ.objective?.color || "#10b981";
                        return (
                          <div
                            key={`${occ.mission.id}-${occ.date}`}
                            className="flex min-w-0 items-center gap-1 overflow-hidden rounded-[4px] border-l-2 bg-muted/70 px-1 py-[2px] text-[10px] leading-none"
                            style={{ borderLeftColor: barColor }}
                          >
                            <span
                              className={cn("h-1.5 w-1.5 shrink-0 rounded-full", qMeta.dotClass)}
                            />
                            <span
                              className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-foreground"
                              style={{ textOverflow: "clip" }}
                            >
                              {occ.mission.title}
                            </span>
                          </div>
                        );
                      })}
                      {pending.length > 4 && (
                        <p className="px-0.5 font-mono text-[9px] leading-tight text-muted-foreground">
                          +{pending.length - 4}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {isTimelineView && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Sticky Day Columns Header */}
            <div
              className={cn(
                "grid shrink-0 border-b border-border/70 pb-1.5",
                viewMode === "week"
                  ? "grid-cols-[40px_repeat(7,minmax(0,1fr))]"
                  : "grid-cols-[44px_repeat(3,minmax(0,1fr))]",
              )}
            >
              <div />
              {timelineDates.map((date) => {
                const items = occurrencesByDate.get(date) ?? [];
                const pendingCount = items.filter((i) => !i.completed).length;
                const isToday = date === today;
                const dayNum = Number(date.slice(8, 10));
                const weekdayShort = formatUTC(date, { weekday: "short" }).replace(".", "");

                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => handleOpenDayModal(date)}
                    className={cn(
                      "flex min-w-0 flex-col items-center rounded-lg py-1 transition-colors hover:bg-muted/50",
                      isToday && "bg-midpoint/10",
                    )}
                  >
                    <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                      {weekdayShort}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs font-bold",
                        isToday && "bg-midpoint text-midpoint-foreground",
                      )}
                    >
                      {dayNum}
                    </span>
                    {pendingCount > 0 && (
                      <span className="mt-0.5 font-mono text-[9px] text-progress">
                        {pendingCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* All-day / Untimed Strip */}
            {timelineDates.some((d) =>
              (occurrencesByDate.get(d) ?? []).some(
                (i) => !i.completed && parseTimeMinutes(i.mission.due_time) === null,
              ),
            ) && (
              <div
                className={cn(
                  "grid max-h-24 shrink-0 gap-0.5 overflow-y-auto border-b border-border/60 py-1",
                  viewMode === "week"
                    ? "grid-cols-[40px_repeat(7,minmax(0,1fr))]"
                    : "grid-cols-[44px_repeat(3,minmax(0,1fr))]",
                )}
              >
                <span className="self-center pr-1 text-right font-mono text-[9px] text-muted-foreground">
                  Día
                </span>
                {timelineDates.map((date) => {
                  const untimed = (occurrencesByDate.get(date) ?? []).filter(
                    (i) => !i.completed && parseTimeMinutes(i.mission.due_time) === null,
                  );
                  return (
                    <div
                      key={date}
                      onClick={() => handleOpenDayModal(date)}
                      className="min-w-0 cursor-pointer space-y-0.5 px-0.5"
                    >
                      {untimed.slice(0, 3).map((occ) => (
                        <div
                          key={`${occ.mission.id}-${occ.date}`}
                          className="overflow-hidden whitespace-nowrap rounded border-l-2 bg-muted/70 px-1 py-0.5 text-[10px] leading-tight text-foreground"
                          style={{
                            borderLeftColor: occ.objective?.color || "#10b981",
                            textOverflow: "clip",
                          }}
                        >
                          {occ.mission.title}
                        </div>
                      ))}
                      {untimed.length > 3 && (
                        <p className="font-mono text-[9px] text-muted-foreground">
                          +{untimed.length - 3}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Vertical Scrollable 24h Timeline */}
            <div
              ref={timelineScrollRef}
              className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-y-contain"
              style={{ WebkitOverflowScrolling: "touch" }}
            >
              <div
                className={cn(
                  "relative grid",
                  viewMode === "week"
                    ? "grid-cols-[40px_repeat(7,minmax(0,1fr))]"
                    : "grid-cols-[44px_repeat(3,minmax(0,1fr))]",
                )}
                style={{ height: 24 * HOUR_HEIGHT }}
              >
                <div className="relative border-r border-border/50">
                  {HOURS.map((hour) => (
                    <div
                      key={hour}
                      className="pr-1 text-right font-mono text-[10px] text-muted-foreground"
                      style={{ height: HOUR_HEIGHT }}
                    >
                      {String(hour).padStart(2, "0")}:00
                    </div>
                  ))}
                </div>

                {timelineDates.map((date) => {
                  const timed = (occurrencesByDate.get(date) ?? []).filter(
                    (i) => !i.completed && parseTimeMinutes(i.mission.due_time) !== null,
                  );
                  const isToday = date === today;

                  return (
                    <div
                      key={date}
                      onClick={() => handleOpenDayModal(date)}
                      className={cn(
                        "relative cursor-pointer border-r border-border/40 last:border-r-0",
                        isToday && "bg-midpoint/[0.03]",
                      )}
                    >
                      {HOURS.map((hour) => (
                        <div
                          key={hour}
                          className="border-b border-border/30"
                          style={{ height: HOUR_HEIGHT }}
                        />
                      ))}

                      {isToday && (
                        <div
                          className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-regress"
                          style={{ top: (nowMinutes / 60) * HOUR_HEIGHT }}
                        />
                      )}

                      {timed.map((occ) => {
                        const mins = parseTimeMinutes(occ.mission.due_time) ?? 0;
                        const top = (mins / 60) * HOUR_HEIGHT;
                        const qMeta = EISENHOWER_META[occ.quadrant];
                        const barColor = occ.objective?.color || "#10b981";
                        return (
                          <div
                            key={`${occ.mission.id}-${occ.date}`}
                            style={{ top, minHeight: 24, borderLeftColor: barColor }}
                            className="absolute inset-x-0.5 z-10 overflow-hidden rounded border border-border/70 border-l-2 bg-card/95 px-1 py-0.5 shadow-sm"
                          >
                            <div className="flex items-center gap-1 overflow-hidden">
                              <span
                                className={cn("h-1.5 w-1.5 shrink-0 rounded-full", qMeta.dotClass)}
                              />
                              <span
                                className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-[10px] font-semibold text-foreground"
                                style={{ textOverflow: "clip" }}
                              >
                                {occ.mission.title}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Day Detail Modal */}
      <Dialog open={dayModalOpen} onOpenChange={setDayModalOpen}>
        <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-lg overflow-x-hidden overflow-y-auto rounded-2xl">
          <DialogHeader className="min-w-0 pr-6 text-left">
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle className="capitalize">
                {formatUTC(selectedDate, { weekday: "long", day: "numeric", month: "long" })}
              </DialogTitle>
              {selectedDate === today && (
                <Badge variant="outline" className="border-midpoint/50 bg-midpoint/15 text-midpoint">
                  Hoy
                </Badge>
              )}
            </div>
            <DialogDescription className="text-left">
              {selectedPendingCount} pendientes · {selectedDayItems.length - selectedPendingCount}{" "}
              realizadas
            </DialogDescription>
          </DialogHeader>

          <div className="flex justify-end">
            <Button type="button" variant="progress" size="sm" onClick={handleOpenNewTask}>
              <Plus className="h-4 w-4" />
              Agregar tarea
            </Button>
          </div>

          {selectedDayItems.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No hay tareas programadas para este día con los filtros actuales.
            </p>
          ) : (
            <ul className="divide-y divide-border/70">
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
                              {isSpontaneousObjective(item.objective) ? (
                                <Sparkles className="h-2.5 w-2.5 text-midpoint" />
                              ) : (
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: item.objective.color }}
                                />
                              )}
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
                        aria-label="Editar tarea"
                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        onClick={() => handleOpenEditTask(item.mission)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Eliminar tarea"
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
        </DialogContent>
      </Dialog>

      <MissionFormDialog
        open={missionDialogOpen}
        onOpenChange={handleMissionDialogOpenChange}
        objectives={sortedObjectives}
        mission={editingMission}
        defaultObjectiveId={
          objectiveFilter !== "all" ? objectiveFilter : spontaneousObjective?.id ?? null
        }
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
            <AlertDialogTitle>¿Eliminar tarea?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará la tarea y se cancelarán sus recordatorios programados.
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