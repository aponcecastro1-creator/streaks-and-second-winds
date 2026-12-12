import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Bell,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  Repeat,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
import { Button } from "@/components/ui/button";
import { addDays, parseISODate, type ISODate } from "@/lib/habit-engine";
import {
  completionKey,
  EISENHOWER_META,
  EISENHOWER_ORDER,
  isMissionCompletedOnDate,
  isSpontaneousObjective,
  normalizeQuadrant,
  normalizeRepeatRule,
  REPEAT_LABELS,
  sortObjectivesByImportance,
  type EisenhowerQuadrant,
} from "@/lib/mission-engine";
import {
  getNativeMissionReminderStatus,
  openMissionExactAlarmSettings,
  requestMissionNotificationPermission,
  syncNativeMissionReminders,
  type MissionReminderStatus,
} from "@/lib/mission-reminders";
import {
  missionCompletionsQueryOptions,
  missionsQueryOptions,
  objectivesQueryOptions,
  useDeleteMission,
  useDeleteObjective,
  useEnsureSpontaneousObjective,
  useToggleMissionCompletion,
  type MissionObjectiveRow,
  type MissionRow,
} from "@/lib/missions-api";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/misiones")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(objectivesQueryOptions()),
      context.queryClient.ensureQueryData(missionsQueryOptions()),
      context.queryClient.ensureQueryData(missionCompletionsQueryOptions()),
    ]),
  head: () => ({
    meta: [
      { title: "Misiones y Tareas — Balance" },
      {
        name: "description",
        content: "Organiza tus misiones y gestiona tus tareas por prioridad Eisenhower con recordatorios.",
      },
      { property: "og:title", content: "Objetivos y misiones — Balance" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  pendingComponent: () => (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="h-40 animate-pulse rounded-2xl bg-card" />
    </main>
  ),
  component: MissionsView,
});

type StatusFilter = "all" | "pending" | "completed";

function getTaskScheduledDates(m: MissionRow): ISODate[] {
  if (m.schedule_type === "custom" && Array.isArray(m.custom_dates) && m.custom_dates.length > 0) {
    return [...m.custom_dates].sort();
  }
  if (m.schedule_type === "range" && m.end_date && m.end_date >= m.due_date) {
    const out: ISODate[] = [];
    let cursor = m.due_date;
    let guard = 0;
    while (cursor <= m.end_date && guard < 120) {
      out.push(cursor);
      cursor = addDays(cursor, 1);
      guard += 1;
    }
    return out;
  }
  return [];
}

function formatDayChip(iso: ISODate): string {
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(parseISODate(iso)));
}

function isTaskCompletedOverall(
  m: MissionRow,
  today: ISODate,
  completedKeys: Set<string>,
): boolean {
  const scheduled = getTaskScheduledDates(m);
  if (scheduled.length > 0) {
    return scheduled.every((d) => completedKeys.has(completionKey(m.id, d)));
  }
  return isMissionCompletedOnDate(m, today, completedKeys);
}

export function MissionsView() {
  const { data: objectives } = useSuspenseQuery(objectivesQueryOptions());
  const { data: missions } = useSuspenseQuery(missionsQueryOptions());
  const { data: completions } = useSuspenseQuery(missionCompletionsQueryOptions());
  const { today } = useToday();

  useEnsureSpontaneousObjective(objectives);

  const toggleCompletion = useToggleMissionCompletion();
  const deleteObjective = useDeleteObjective();
  const deleteMission = useDeleteMission();

  const [quadrantFilter, setQuadrantFilter] = useState<EisenhowerQuadrant | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  const [objDialogOpen, setObjDialogOpen] = useState(false);
  const [editingObjective, setEditingObjective] = useState<MissionObjectiveRow | null>(null);
  const [missionDialogOpen, setMissionDialogOpen] = useState(false);
  const [editingMission, setEditingMission] = useState<MissionRow | null>(null);
  const [defaultObjectiveId, setDefaultObjectiveId] = useState<string | null>(null);

  const [confirmDeleteObj, setConfirmDeleteObj] = useState<MissionObjectiveRow | null>(null);
  const [confirmDeleteMissionId, setConfirmDeleteMissionId] = useState<string | null>(null);
  const [permStatus, setPermStatus] = useState<MissionReminderStatus | null>(null);

  useEffect(() => {
    void syncNativeMissionReminders(missions, objectives, completions);
    void getNativeMissionReminderStatus().then(setPermStatus);
  }, [missions, objectives, completions]);

  const completedKeys = useMemo(
    () => new Set(completions.map((c) => completionKey(c.mission_id, c.occurrence_date))),
    [completions],
  );

  const orderedObjectives = useMemo(
    () => sortObjectivesByImportance(objectives),
    [objectives],
  );

  const spontaneousObjective = useMemo(
    () => orderedObjectives.find((o) => isSpontaneousObjective(o)) ?? null,
    [orderedObjectives],
  );

  const missionsByObjective = useMemo(() => {
    const map = new Map<string, MissionRow[]>();
    for (const m of missions) {
      const list = map.get(m.objective_id) ?? [];
      list.push(m);
      map.set(m.objective_id, list);
    }
    for (const [key, list] of map.entries()) {
      map.set(
        key,
        [...list].sort((a, b) => {
          const doneA = isTaskCompletedOverall(a, today, completedKeys);
          const doneB = isTaskCompletedOverall(b, today, completedKeys);
          if (doneA !== doneB) return doneA ? 1 : -1;
          const qA = EISENHOWER_ORDER.indexOf(normalizeQuadrant(a.quadrant));
          const qB = EISENHOWER_ORDER.indexOf(normalizeQuadrant(b.quadrant));
          if (qA !== qB) return qA - qB;
          const dateDiff = a.due_date.localeCompare(b.due_date);
          if (dateDiff !== 0) return dateDiff;
          return (a.due_time ?? "99:99").localeCompare(b.due_time ?? "99:99");
        }),
      );
    }
    return map;
  }, [missions, today, completedKeys]);

  const hasActiveReminders = useMemo(
    () => missions.some((m) => m.reminder_enabled),
    [missions],
  );

  const showPermBanner =
    hasActiveReminders &&
    permStatus !== null &&
    (!permStatus.notificationsAllowed || !permStatus.exactAlarmAllowed);

  const totalPending = useMemo(
    () => missions.filter((m) => !isTaskCompletedOverall(m, today, completedKeys)).length,
    [missions, today, completedKeys],
  );

  const hasActiveFilter = quadrantFilter !== "all" || statusFilter !== "all";

  const visibleObjectives = useMemo(() => {
    if (!hasActiveFilter) return orderedObjectives;
    return orderedObjectives.filter((obj) => {
      const objTasks = missionsByObjective.get(obj.id) ?? [];
      return objTasks.some((m) => {
        if (quadrantFilter !== "all" && normalizeQuadrant(m.quadrant) !== quadrantFilter) {
          return false;
        }
        const done = isTaskCompletedOverall(m, today, completedKeys);
        if (statusFilter === "pending") return !done;
        if (statusFilter === "completed") return done;
        return true;
      });
    });
  }, [hasActiveFilter, orderedObjectives, missionsByObjective, quadrantFilter, statusFilter, today, completedKeys]);

  const handleToggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleDeleteObjectiveConfirm = async () => {
    if (!confirmDeleteObj) return;
    const id = confirmDeleteObj.id;
    setConfirmDeleteObj(null);
    try {
      await deleteObjective.mutateAsync(id);
      toast.success("Misión eliminada.");
    } catch {
      toast.error("No se pudo eliminar la misión.");
    }
  };

  const handleDeleteMissionConfirm = async () => {
    if (!confirmDeleteMissionId) return;
    const id = confirmDeleteMissionId;
    setConfirmDeleteMissionId(null);
    try {
      await deleteMission.mutateAsync(id);
      toast.success("Tarea eliminada.");
    } catch {
      toast.error("No se pudo eliminar la tarea.");
    }
  };

  return (
    <div className="relative flex min-h-full flex-col">
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-5 sm:px-6 sm:pt-7">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight sm:text-2xl">
              <Target className="h-5 w-5 shrink-0 text-progress sm:h-6 sm:w-6" />
              <span className="truncate">Misiones y Tareas</span>
            </h1>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              {objectives.length} {objectives.length === 1 ? "misión" : "misiones"} · {totalPending}{" "}
              {totalPending === 1 ? "tarea pendiente" : "tareas pendientes"}
            </p>
          </div>

          <Button
            type="button"
            variant="hero"
            size="sm"
            className="shrink-0"
            onClick={() => {
              setEditingObjective(null);
              setObjDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nueva misión
          </Button>
        </div>

        {showPermBanner && permStatus && (
          <section className="mt-4 rounded-2xl border border-midpoint/40 bg-midpoint/10 p-3.5">
            <div className="flex items-start gap-2 text-xs font-semibold text-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-midpoint" />
              <span>Activa los permisos para recibir recordatorios de tus tareas en Android</span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {!permStatus.notificationsAllowed && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() =>
                    void requestMissionNotificationPermission().then(() =>
                      getNativeMissionReminderStatus().then(setPermStatus),
                    )
                  }
                >
                  Permitir notificaciones
                </Button>
              )}
              {!permStatus.exactAlarmAllowed && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => void openMissionExactAlarmSettings()}
                >
                  Activar alarmas exactas
                </Button>
              )}
            </div>
          </section>
        )}

        {/* Eisenhower & Status Filters (by Tareas) */}
        <section className="mt-5 space-y-2.5 rounded-2xl border bg-card p-3.5 shadow-card sm:p-4">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5" data-no-swipe>
            <button
              type="button"
              onClick={() => setQuadrantFilter("all")}
              className={cn(
                "shrink-0 touch-manipulation rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                quadrantFilter === "all"
                  ? "border-foreground/40 bg-foreground text-background"
                  : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
              )}
            >
              Todas ({missions.length})
            </button>
            {EISENHOWER_ORDER.map((q) => {
              const meta = EISENHOWER_META[q];
              const active = quadrantFilter === q;
              const count = missions.filter((m) => normalizeQuadrant(m.quadrant) === q).length;
              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuadrantFilter(q)}
                  className={cn(
                    "inline-flex shrink-0 touch-manipulation items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                    active
                      ? meta.badgeClass
                      : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", meta.dotClass)} />
                  {meta.shortLabel} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { key: "all", label: "Todas" },
                { key: "pending", label: "Pendientes" },
                { key: "completed", label: "Realizadas" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setStatusFilter(item.key)}
                className={cn(
                  "touch-manipulation rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                  statusFilter === item.key
                    ? "border-progress/50 bg-progress/15 text-progress"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {/* Missions List */}
        {visibleObjectives.length === 0 ? (
          <p className="mt-8 text-center text-sm text-muted-foreground">
            No hay tareas que coincidan con los filtros seleccionados.
          </p>
        ) : (
          <div className="mt-5 space-y-4">
            {visibleObjectives.map((obj) => {
              const isSpontaneous = isSpontaneousObjective(obj);
              const objMissions = missionsByObjective.get(obj.id) ?? [];
              const filteredMissions = objMissions.filter((m) => {
                if (quadrantFilter !== "all" && normalizeQuadrant(m.quadrant) !== quadrantFilter) {
                  return false;
                }
                const done = isTaskCompletedOverall(m, today, completedKeys);
                if (statusFilter === "pending") return !done;
                if (statusFilter === "completed") return done;
                return true;
              });
              const collapsed = Boolean(collapsedIds[obj.id]);

              return (
                <section
                  key={obj.id}
                  className="rounded-2xl border border-border/80 bg-card p-4 shadow-card sm:p-5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCollapse(obj.id)}
                        className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                      >
                        <span
                          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-white"
                          style={{ backgroundColor: obj.color }}
                        >
                          {isSpontaneous ? (
                            <Sparkles className="h-4 w-4" />
                          ) : (
                            <Target className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h2 className="break-words text-base font-bold leading-snug sm:text-lg">
                              {obj.title}
                            </h2>
                            {isSpontaneous && (
                              <span className="rounded-full border border-midpoint/40 bg-midpoint/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-midpoint">
                                Predefinida
                              </span>
                            )}
                          </div>
                        </div>
                        {collapsed ? (
                          <ChevronRight className="mt-1.5 h-4 w-4 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="mt-1.5 h-4 w-4 shrink-0 text-muted-foreground" />
                        )}
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Editar misión"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setEditingObjective(obj);
                            setObjDialogOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {!isSpontaneous && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Eliminar misión"
                            className="h-8 w-8 text-muted-foreground hover:text-regress"
                            onClick={() => setConfirmDeleteObj(obj)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pl-11">
                      <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">
                        {obj.description ||
                          (isSpontaneous
                            ? "Tareas rápidas sin una misión definida."
                            : "Sin descripción")}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={`Agregar tarea a ${obj.title}`}
                        className="h-7 w-7 shrink-0 rounded-full border-progress/40 text-progress hover:bg-progress/10"
                        onClick={() => {
                          setEditingMission(null);
                          setDefaultObjectiveId(obj.id);
                          setMissionDialogOpen(true);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {!collapsed && (
                    <div className="mt-3 border-t border-border/60 pt-3">
                      {filteredMissions.length === 0 ? (
                        <p className="py-2 text-xs text-muted-foreground">
                          {objMissions.length === 0
                            ? "Esta misión aún no tiene tareas. Pulsa «+» para agregar una."
                            : "No hay tareas en este filtro."}
                        </p>
                      ) : (
                        <ul className="divide-y divide-border/60">
                          {filteredMissions.map((m) => {
                            const isRepeating = normalizeRepeatRule(m.repeat_rule) !== "none";
                            const scheduledDates = getTaskScheduledDates(m);
                            const isMultiDay = scheduledDates.length > 0;
                            const doneCount = isMultiDay
                              ? scheduledDates.filter((d) =>
                                  completedKeys.has(completionKey(m.id, d)),
                                ).length
                              : 0;
                            const done = isTaskCompletedOverall(m, today, completedKeys);
                            const qMeta = EISENHOWER_META[normalizeQuadrant(m.quadrant)];

                            const quickToggleDate = isMultiDay
                              ? scheduledDates.includes(today)
                                ? today
                                : scheduledDates.find(
                                    (d) => !completedKeys.has(completionKey(m.id, d)),
                                  ) ?? scheduledDates[0] ?? today
                              : today;
                            const quickToggleDone = isMultiDay
                              ? completedKeys.has(completionKey(m.id, quickToggleDate))
                              : done;

                            return (
                              <li
                                key={m.id}
                                className="flex flex-col gap-2 py-2.5 first:pt-1 last:pb-0"
                              >
                                <div className="flex items-start justify-between gap-2.5">
                                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                    <button
                                      type="button"
                                      disabled={toggleCompletion.isPending}
                                      aria-label={
                                        quickToggleDone
                                          ? "Desmarcar tarea"
                                          : "Marcar tarea como realizada"
                                      }
                                      onClick={() =>
                                        void toggleCompletion.mutateAsync({
                                          mission: m,
                                          date: quickToggleDate,
                                          currentlyCompleted: quickToggleDone,
                                        })
                                      }
                                      className={cn(
                                        "mt-0.5 flex h-5 w-5 shrink-0 touch-manipulation items-center justify-center rounded-full border-2 transition-colors",
                                        done
                                          ? "border-progress bg-progress text-progress-foreground"
                                          : "border-muted-foreground/50 hover:border-progress",
                                      )}
                                    >
                                      {done && <Check className="h-3 w-3 stroke-[3]" />}
                                    </button>

                                    <div className="min-w-0 flex-1">
                                      <p
                                        className={cn(
                                          "text-sm font-medium leading-snug",
                                          done && "text-muted-foreground line-through",
                                        )}
                                      >
                                        {m.title}
                                      </p>
                                      {m.description && (
                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                          {m.description}
                                        </p>
                                      )}
                                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                                        <span
                                          className={cn(
                                            "rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold",
                                            qMeta.badgeClass,
                                          )}
                                        >
                                          {qMeta.shortLabel}
                                        </span>
                                        <span className="inline-flex items-center gap-1 font-mono">
                                          <Calendar className="h-3 w-3" />
                                          {m.schedule_type === "range" && m.end_date
                                            ? `${m.due_date} → ${m.end_date}`
                                            : isMultiDay
                                              ? `${scheduledDates.length} días`
                                              : m.due_date}
                                        </span>
                                        {m.due_time && (
                                          <span className="inline-flex items-center gap-1 font-mono">
                                            <Clock className="h-3 w-3" />
                                            {m.due_time}
                                          </span>
                                        )}
                                        {isRepeating && (
                                          <span className="inline-flex items-center gap-1 text-progress">
                                            <Repeat className="h-3 w-3" />
                                            {REPEAT_LABELS[normalizeRepeatRule(m.repeat_rule)]}
                                            {done && " · Hoy ✓"}
                                          </span>
                                        )}
                                        {m.reminder_enabled && (
                                          <span className="inline-flex items-center gap-1 text-midpoint">
                                            <Bell className="h-3 w-3" />
                                            Recordatorio
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-0.5">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Editar tarea"
                                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                      onClick={() => {
                                        setEditingMission(m);
                                        setDefaultObjectiveId(obj.id);
                                        setMissionDialogOpen(true);
                                      }}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Eliminar tarea"
                                      className="h-8 w-8 text-muted-foreground hover:text-regress"
                                      onClick={() => setConfirmDeleteMissionId(m.id)}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                </div>

                                {isMultiDay && (
                                  <div className="space-y-1.5 pl-7">
                                    <div className="flex items-center gap-2">
                                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                        <div
                                          className="h-full rounded-full bg-progress transition-all"
                                          style={{
                                            width: `${Math.round(
                                              (doneCount / scheduledDates.length) * 100,
                                            )}%`,
                                          }}
                                        />
                                      </div>
                                      <span className="font-mono text-[10px] font-semibold text-muted-foreground">
                                        {doneCount}/{scheduledDates.length}
                                      </span>
                                    </div>
                                    <div
                                      className="flex flex-wrap gap-1"
                                      data-no-swipe
                                    >
                                      {scheduledDates.map((d) => {
                                        const dayDone = completedKeys.has(completionKey(m.id, d));
                                        return (
                                          <button
                                            key={d}
                                            type="button"
                                            disabled={toggleCompletion.isPending}
                                            onClick={() =>
                                              void toggleCompletion.mutateAsync({
                                                mission: m,
                                                date: d,
                                                currentlyCompleted: dayDone,
                                              })
                                            }
                                            className={cn(
                                              "touch-manipulation rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors",
                                              dayDone
                                                ? "border-progress/50 bg-progress/15 text-progress line-through"
                                                : d === today
                                                  ? "border-midpoint/60 bg-midpoint/10 text-foreground"
                                                  : "border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground",
                                            )}
                                          >
                                            {formatDayChip(d)}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* Floating Bottom-Right Add Task FAB */}
      <div className="pointer-events-none sticky bottom-4 z-30 flex justify-end px-4 pb-2 sm:px-6">
        <Button
          type="button"
          variant="hero"
          size="icon"
          aria-label="Nueva tarea"
          disabled={orderedObjectives.length === 0}
          className="pointer-events-auto h-14 w-14 rounded-full shadow-lg"
          onClick={() => {
            setEditingMission(null);
            setDefaultObjectiveId(spontaneousObjective?.id ?? orderedObjectives[0]?.id ?? null);
            setMissionDialogOpen(true);
          }}
        >
          <Plus className="h-6 w-6" />
        </Button>
      </div>

      <ObjectiveFormDialog
        open={objDialogOpen}
        onOpenChange={setObjDialogOpen}
        objective={editingObjective}
      />

      <MissionFormDialog
        open={missionDialogOpen}
        onOpenChange={setMissionDialogOpen}
        objectives={orderedObjectives}
        mission={editingMission}
        defaultObjectiveId={defaultObjectiveId}
        defaultDate={today}
      />

      <AlertDialog
        open={Boolean(confirmDeleteObj)}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteObj(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar misión «{confirmDeleteObj?.title}»?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán también todas las tareas ligadas a esta misión.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteObjectiveConfirm}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(confirmDeleteMissionId)}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteMissionId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar tarea?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción borrará la tarea y cancelará sus recordatorios programados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteMissionConfirm}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}