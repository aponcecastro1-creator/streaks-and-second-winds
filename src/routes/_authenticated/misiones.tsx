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
import {
  completionKey,
  EISENHOWER_META,
  EISENHOWER_ORDER,
  isMissionCompletedOnDate,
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
      { title: "Misiones y Objetivos — Balance" },
      {
        name: "description",
        content: "Organiza tus objetivos según la matriz Eisenhower y gestiona misiones repetitivas con recordatorios.",
      },
      { property: "og:title", content: "Misiones y Objetivos — Balance" },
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

export function MissionsView() {
  const { data: objectives } = useSuspenseQuery(objectivesQueryOptions());
  const { data: missions } = useSuspenseQuery(missionsQueryOptions());
  const { data: completions } = useSuspenseQuery(missionCompletionsQueryOptions());
  const { today } = useToday();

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

  const sortedObjectives = useMemo(() => {
    const ordered = sortObjectivesByImportance(objectives);
    if (quadrantFilter === "all") return ordered;
    return ordered.filter((o) => normalizeQuadrant(o.quadrant) === quadrantFilter);
  }, [objectives, quadrantFilter]);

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
          const doneA = isMissionCompletedOnDate(a, today, completedKeys);
          const doneB = isMissionCompletedOnDate(b, today, completedKeys);
          if (doneA !== doneB) return doneA ? 1 : -1;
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
    () =>
      missions.filter((m) => !isMissionCompletedOnDate(m, today, completedKeys)).length,
    [missions, today, completedKeys],
  );

  const handleToggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleDeleteObjectiveConfirm = async () => {
    if (!confirmDeleteObj) return;
    const id = confirmDeleteObj.id;
    setConfirmDeleteObj(null);
    try {
      await deleteObjective.mutateAsync(id);
      toast.success("Objetivo eliminado.");
    } catch {
      toast.error("No se pudo eliminar el objetivo.");
    }
  };

  const handleDeleteMissionConfirm = async () => {
    if (!confirmDeleteMissionId) return;
    const id = confirmDeleteMissionId;
    setConfirmDeleteMissionId(null);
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
            <Target className="h-3.5 w-3.5 text-progress" /> Objetivos y Misiones
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Panel de ejecución
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            {objectives.length} objetivos · {totalPending} misiones pendientes
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingObjective(null);
              setObjDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nuevo objetivo
          </Button>
          <Button
            type="button"
            variant="hero"
            size="sm"
            disabled={objectives.length === 0}
            onClick={() => {
              setEditingMission(null);
              setDefaultObjectiveId(sortedObjectives[0]?.id ?? null);
              setMissionDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nueva misión
          </Button>
        </div>
      </div>

      {showPermBanner && permStatus && (
        <section className="mt-4 rounded-2xl border border-midpoint/40 bg-midpoint/10 p-3.5">
          <div className="flex items-start gap-2 text-xs font-semibold text-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-midpoint" />
            <span>Activa los permisos para recibir recordatorios de tus misiones en Android</span>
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

      {/* Eisenhower & Status Filters */}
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
            Todos ({objectives.length})
          </button>
          {EISENHOWER_ORDER.map((q) => {
            const meta = EISENHOWER_META[q];
            const active = quadrantFilter === q;
            const count = objectives.filter((o) => normalizeQuadrant(o.quadrant) === q).length;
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

      {/* Objectives (Lists) */}
      {objectives.length === 0 ? (
        <section className="mt-6 rounded-3xl border border-dashed bg-card/50 p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-progress/15 text-progress">
            <Target className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-xl font-bold">Crea tu primer objetivo</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Cada objetivo funciona como una lista clasificada en la matriz Eisenhower (Q1–Q4) donde podrás asignar misiones puntuales o repetitivas.
          </p>
          <Button
            type="button"
            variant="hero"
            className="mt-5"
            onClick={() => {
              setEditingObjective(null);
              setObjDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Crear objetivo
          </Button>
        </section>
      ) : sortedObjectives.length === 0 ? (
        <p className="mt-8 text-center text-sm text-muted-foreground">
          No hay objetivos en este cuadrante de la matriz Eisenhower.
        </p>
      ) : (
        <div className="mt-5 space-y-4">
          {sortedObjectives.map((obj) => {
            const q = normalizeQuadrant(obj.quadrant);
            const qMeta = EISENHOWER_META[q];
            const objMissions = missionsByObjective.get(obj.id) ?? [];
            const filteredMissions = objMissions.filter((m) => {
              const done = isMissionCompletedOnDate(m, today, completedKeys);
              if (statusFilter === "pending") return !done;
              if (statusFilter === "completed") return done;
              return true;
            });
            const pendingCount = objMissions.filter(
              (m) => !isMissionCompletedOnDate(m, today, completedKeys),
            ).length;
            const collapsed = Boolean(collapsedIds[obj.id]);

            return (
              <section
                key={obj.id}
                className={cn("rounded-2xl border bg-card p-4 shadow-card sm:p-5", qMeta.borderClass)}
              >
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
                      <Target className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="truncate text-base font-bold sm:text-lg">{obj.title}</h2>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold",
                            qMeta.badgeClass,
                          )}
                        >
                          {qMeta.code} · {qMeta.label}
                        </span>
                      </div>
                      {obj.description && (
                        <p className="mt-0.5 text-xs text-muted-foreground">{obj.description}</p>
                      )}
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        {pendingCount} pendientes · {objMissions.length} total
                      </p>
                    </div>
                    {collapsed ? (
                      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 px-2.5 text-xs"
                      onClick={() => {
                        setEditingMission(null);
                        setDefaultObjectiveId(obj.id);
                        setMissionDialogOpen(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Misión
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Editar objetivo"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setEditingObjective(obj);
                        setObjDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Eliminar objetivo"
                      className="h-8 w-8 text-muted-foreground hover:text-regress"
                      onClick={() => setConfirmDeleteObj(obj)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {!collapsed && (
                  <div className="mt-3 border-t border-border/60 pt-3">
                    {filteredMissions.length === 0 ? (
                      <p className="py-2 text-xs text-muted-foreground">
                        {objMissions.length === 0
                          ? "Este objetivo aún no tiene misiones. Pulsa «+ Misión» para agregar una."
                          : "No hay misiones en este filtro."}
                      </p>
                    ) : (
                      <ul className="divide-y divide-border/60">
                        {filteredMissions.map((m) => {
                          const isRepeating = normalizeRepeatRule(m.repeat_rule) !== "none";
                          const done = isMissionCompletedOnDate(m, today, completedKeys);
                          return (
                            <li
                              key={m.id}
                              className="flex items-start justify-between gap-2.5 py-2.5 first:pt-1 last:pb-0"
                            >
                              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                <button
                                  type="button"
                                  disabled={toggleCompletion.isPending}
                                  aria-label={
                                    done ? "Desmarcar misión" : "Marcar misión como realizada"
                                  }
                                  onClick={() =>
                                    void toggleCompletion.mutateAsync({
                                      mission: m,
                                      date: today,
                                      currentlyCompleted: done,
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
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                                    <span className="inline-flex items-center gap-1 font-mono">
                                      <Calendar className="h-3 w-3" />
                                      {m.due_date}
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
                                  aria-label="Editar misión"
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
                                  aria-label="Eliminar misión"
                                  className="h-8 w-8 text-muted-foreground hover:text-regress"
                                  onClick={() => setConfirmDeleteMissionId(m.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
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

      <ObjectiveFormDialog
        open={objDialogOpen}
        onOpenChange={setObjDialogOpen}
        objective={editingObjective}
      />

      <MissionFormDialog
        open={missionDialogOpen}
        onOpenChange={setMissionDialogOpen}
        objectives={sortObjectivesByImportance(objectives)}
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
            <AlertDialogTitle>¿Eliminar objetivo «{confirmDeleteObj?.title}»?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán también todas las misiones ligadas a este objetivo.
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
            <AlertDialogTitle>¿Eliminar misión?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción borrará la misión y cancelará sus recordatorios programados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteMissionConfirm}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}