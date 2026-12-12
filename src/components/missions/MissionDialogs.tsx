import {
  Bell,
  Calendar,
  Clock,
  Plus,
  Repeat,
  ShieldAlert,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { prepareCompletionSound } from "@/lib/completion-sound";
import { addDays, localToday } from "@/lib/habit-engine";
import {
  EISENHOWER_META,
  EISENHOWER_ORDER,
  isSpontaneousObjective,
  normalizeQuadrant,
  normalizeRepeatRule,
  OBJECTIVE_COLORS,
  REMINDER_OFFSET_OPTIONS,
  REPEAT_LABELS,
  type EisenhowerQuadrant,
  type RepeatRule,
} from "@/lib/mission-engine";
import {
  getNativeMissionReminderStatus,
  openMissionExactAlarmSettings,
  requestMissionNotificationPermission,
  type MissionReminderStatus,
} from "@/lib/mission-reminders";
import {
  useCreateMission,
  useCreateObjective,
  useUpdateMission,
  useUpdateObjective,
  type MissionObjectiveRow,
  type MissionRow,
} from "@/lib/missions-api";
import { cn } from "@/lib/utils";

type TaskScheduleMode = "single" | "range" | "custom" | "repeat";

function normalizeScheduleMode(mission: MissionRow): TaskScheduleMode {
  const st = mission.schedule_type;
  if (st === "range" || st === "custom" || st === "repeat" || st === "single") {
    return st;
  }
  return normalizeRepeatRule(mission.repeat_rule) !== "none" ? "repeat" : "single";
}

function getReadableError(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err) {
    const msg = String((err as { message: unknown }).message).trim();
    if (msg) return `${fallback} (${msg})`;
  }
  return fallback;
}

export function ObjectiveFormDialog({
  open,
  onOpenChange,
  objective,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  objective?: MissionObjectiveRow | null;
}) {
  const createObjective = useCreateObjective();
  const updateObjective = useUpdateObjective();
  const isEdit = Boolean(objective);
  const busy = createObjective.isPending || updateObjective.isPending;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<string>(OBJECTIVE_COLORS[0] ?? "#10b981");
  const [formError, setFormError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setFormError(null);
      if (objective) {
        setTitle(objective.title);
        setDescription(objective.description ?? "");
        setColor(objective.color || OBJECTIVE_COLORS[0] || "#10b981");
      } else {
        setTitle("");
        setDescription("");
        setColor(OBJECTIVE_COLORS[0] ?? "#10b981");
      }
    }
    wasOpenRef.current = open;
  }, [open, objective]);

  const handleSave = async () => {
    if (busy) return;
    setFormError(null);

    try {
      const cleanTitle = title.trim().slice(0, 80);
      if (!cleanTitle) {
        const msg = "Escribe un nombre para la misión.";
        setFormError(msg);
        toast.error(msg);
        return;
      }

      const isSpontaneous = Boolean(objective && isSpontaneousObjective(objective));
      const payload = {
        title: cleanTitle,
        description: description.trim().slice(0, 400) || null,
        quadrant: objective?.quadrant || "q1",
        color,
        icon: isSpontaneous ? "sparkles" : objective?.icon || "target",
      };

      if (isEdit && objective) {
        await updateObjective.mutateAsync({ id: objective.id, values: payload });
        toast.success("Misión actualizada.");
      } else {
        await createObjective.mutateAsync(payload);
        toast.success("Misión creada.");
      }
      onOpenChange(false);
    } catch (err) {
      const msg = getReadableError(err, "No se pudo guardar la misión.");
      setFormError(msg);
      toast.error(msg);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleSave();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-md overflow-x-hidden overflow-y-auto rounded-2xl">
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle className="flex items-center gap-2">
            <Target className="h-4 w-4 shrink-0 text-progress" />
            <span className="truncate">{isEdit ? "Editar misión" : "Nueva misión"}</span>
          </DialogTitle>
          <DialogDescription className="text-left">
            Agrupa tus tareas bajo una misma misión o proyecto.
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={onSubmit} className="min-w-0 space-y-4">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="obj-title">Nombre de la misión</Label>
            <Input
              id="obj-title"
              maxLength={80}
              placeholder="Ej. Proyecto tesis, Salud física, Orden en casa..."
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError(null);
              }}
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="obj-desc">Descripción (opcional)</Label>
            <Textarea
              id="obj-desc"
              rows={2}
              maxLength={400}
              placeholder="¿Qué quieres lograr con esta lista de tareas?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label>Color distintivo</Label>
            <div className="flex flex-wrap gap-2">
              {OBJECTIVE_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Color ${hex}`}
                  onClick={() => setColor(hex)}
                  className={cn(
                    "h-8 w-8 rounded-full border-2 transition-transform",
                    color === hex ? "scale-110 border-foreground" : "border-transparent opacity-75",
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-regress/50 bg-regress/10 px-3 py-2 text-xs font-medium text-regress"
            >
              {formError}
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="hero"
              disabled={busy}
              onMouseDown={(e) => e.preventDefault()}
              onTouchStart={(e) => e.stopPropagation()}
              onClick={() => void handleSave()}
            >
              {busy ? "Guardando..." : isEdit ? "Guardar cambios" : "Crear misión"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function MissionFormDialog({
  open,
  onOpenChange,
  objectives,
  mission,
  defaultObjectiveId,
  defaultDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  objectives: MissionObjectiveRow[];
  mission?: MissionRow | null;
  defaultObjectiveId?: string | null;
  defaultDate?: string | null;
}) {
  const createMission = useCreateMission();
  const updateMission = useUpdateMission();
  const isEdit = Boolean(mission);
  const busy = createMission.isPending || updateMission.isPending;

  const spontaneousObj = useMemo(
    () => objectives.find((o) => isSpontaneousObjective(o)) ?? null,
    [objectives],
  );

  const [objectiveId, setObjectiveId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [quadrant, setQuadrant] = useState<EisenhowerQuadrant>("q1");
  const [scheduleMode, setScheduleMode] = useState<TaskScheduleMode>("single");
  const [dueDate, setDueDate] = useState(localToday());
  const [endDate, setEndDate] = useState(localToday());
  const [customDates, setCustomDates] = useState<string[]>([]);
  const [customDateInput, setCustomDateInput] = useState(localToday());
  const [dueTime, setDueTime] = useState("");
  const [repeatRule, setRepeatRule] = useState<RepeatRule>("daily");
  const [repeatEndDate, setRepeatEndDate] = useState("");
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderOffset, setReminderOffset] = useState(0);
  const [permStatus, setPermStatus] = useState<MissionReminderStatus | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setFormError(null);
      if (mission) {
        const mode = normalizeScheduleMode(mission);
        setObjectiveId(mission.objective_id);
        setTitle(mission.title);
        setDescription(mission.description ?? "");
        setQuadrant(normalizeQuadrant(mission.quadrant));
        setScheduleMode(mode);
        setDueDate(mission.due_date);
        setEndDate(mission.end_date || addDays(mission.due_date, 2));
        const savedCustom =
          Array.isArray(mission.custom_dates) && mission.custom_dates.length > 0
            ? [...mission.custom_dates].sort()
            : [mission.due_date];
        setCustomDates(savedCustom);
        setCustomDateInput(savedCustom[savedCustom.length - 1] || mission.due_date);
        setDueTime(mission.due_time ?? "");
        setRepeatRule(
          normalizeRepeatRule(mission.repeat_rule) === "none"
            ? "daily"
            : normalizeRepeatRule(mission.repeat_rule),
        );
        setRepeatEndDate(mission.repeat_end_date ?? "");
        setReminderEnabled(mission.reminder_enabled);
        setReminderOffset(mission.reminder_offset_minutes ?? 0);
      } else {
        const baseDate = defaultDate || localToday();
        const fallbackObj =
          defaultObjectiveId || spontaneousObj?.id || objectives[0]?.id || "";
        setObjectiveId(fallbackObj);
        setTitle("");
        setDescription("");
        setQuadrant("q1");
        setScheduleMode("single");
        setDueDate(baseDate);
        setEndDate(addDays(baseDate, 2));
        setCustomDates([baseDate]);
        setCustomDateInput(baseDate);
        setDueTime("");
        setRepeatRule("daily");
        setRepeatEndDate("");
        setReminderEnabled(false);
        setReminderOffset(0);
      }
      void getNativeMissionReminderStatus().then(setPermStatus);
    }
    wasOpenRef.current = open;
  }, [open, mission, defaultObjectiveId, defaultDate, objectives, spontaneousObj]);

  useEffect(() => {
    if (open && !objectiveId && objectives.length > 0) {
      setObjectiveId(defaultObjectiveId || spontaneousObj?.id || objectives[0]?.id || "");
    }
  }, [open, objectiveId, objectives, defaultObjectiveId, spontaneousObj]);

  const handleToggleReminder = async (checked: boolean) => {
    setReminderEnabled(checked);
    if (checked) {
      if (!dueTime) {
        setDueTime("09:00");
      }
      const status = await getNativeMissionReminderStatus();
      setPermStatus(status);
      if (status && !status.notificationsAllowed) {
        const granted = await requestMissionNotificationPermission();
        const updated = await getNativeMissionReminderStatus();
        setPermStatus(updated ?? { notificationsAllowed: granted, exactAlarmAllowed: true });
      }
    }
  };

  const handleAddCustomDate = () => {
    const clean = customDateInput.trim();
    if (!clean) return;
    setCustomDates((prev) => (prev.includes(clean) ? prev : [...prev, clean].sort()));
    if (formError) setFormError(null);
  };

  const handleRemoveCustomDate = (dateToRemove: string) => {
    setCustomDates((prev) => prev.filter((d) => d !== dateToRemove));
  };

  const handleSave = async () => {
    if (busy) return;
    setFormError(null);
    prepareCompletionSound();

    const resolvedObjectiveId =
      objectiveId || defaultObjectiveId || spontaneousObj?.id || objectives[0]?.id || "";

    if (!resolvedObjectiveId) {
      const msg = "Primero selecciona o crea una misión.";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    const cleanTitle = title.trim().slice(0, 100);
    if (!cleanTitle) {
      const msg = "Escribe un nombre para la tarea.";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    if (scheduleMode === "range") {
      if (!dueDate || !endDate) {
        const msg = "Selecciona la fecha de inicio y fin.";
        setFormError(msg);
        toast.error(msg);
        return;
      }
      if (endDate < dueDate) {
        const msg = "La fecha «Hasta» debe ser igual o posterior a «Desde».";
        setFormError(msg);
        toast.error(msg);
        return;
      }
    } else if (scheduleMode === "custom") {
      if (customDates.length === 0) {
        const msg = "Agrega al menos un día para esta tarea.";
        setFormError(msg);
        toast.error(msg);
        return;
      }
    } else if (!dueDate) {
      const msg = "Selecciona una fecha.";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    const cleanTime = dueTime.trim() || null;
    if (reminderEnabled && !cleanTime) {
      const msg = "Elige una hora para poder activar el recordatorio.";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    const sortedCustom = [...customDates].sort();
    const resolvedDueDate =
      scheduleMode === "custom" ? (sortedCustom[0] ?? localToday()) : dueDate;

    const payload = {
      objective_id: resolvedObjectiveId,
      title: cleanTitle,
      description: description.trim().slice(0, 500) || null,
      quadrant,
      schedule_type: scheduleMode,
      due_date: resolvedDueDate,
      end_date: scheduleMode === "range" ? endDate : null,
      custom_dates: scheduleMode === "custom" ? sortedCustom : [],
      due_time: cleanTime,
      repeat_rule: scheduleMode === "repeat" ? repeatRule : "none",
      repeat_end_date: scheduleMode === "repeat" ? repeatEndDate.trim() || null : null,
      reminder_enabled: reminderEnabled,
      reminder_offset_minutes: reminderEnabled ? reminderOffset : 0,
    };

    try {
      if (isEdit && mission) {
        await updateMission.mutateAsync({ id: mission.id, values: payload });
        toast.success("Tarea actualizada.");
      } else {
        await createMission.mutateAsync(payload);
        toast.success("Tarea agregada.");
      }
      onOpenChange(false);
    } catch (err) {
      const msg = getReadableError(err, "No se pudo guardar la tarea.");
      setFormError(msg);
      toast.error(msg);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleSave();
  };

  const missingReminderPerms =
    reminderEnabled &&
    permStatus !== null &&
    (!permStatus.notificationsAllowed || !permStatus.exactAlarmAllowed);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-md overflow-x-hidden overflow-y-auto rounded-2xl">
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle className="truncate">{isEdit ? "Editar tarea" : "Nueva tarea"}</DialogTitle>
          <DialogDescription className="text-left">
            Asígnala a una misión, define su prioridad y programa fechas o recordatorios.
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={onSubmit} className="min-w-0 space-y-4">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="mission-objective">Misión ligada</Label>
            <Select value={objectiveId} onValueChange={setObjectiveId}>
              <SelectTrigger id="mission-objective" className="w-full min-w-0">
                <SelectValue placeholder="Selecciona una misión" />
              </SelectTrigger>
              <SelectContent>
                {objectives.map((obj) => (
                  <SelectItem key={obj.id} value={obj.id}>
                    <span className="inline-flex items-center gap-2">
                      {isSpontaneousObjective(obj) ? (
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-midpoint" />
                      ) : (
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: obj.color }}
                        />
                      )}
                      <span className="truncate">{obj.title}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="mission-title">Tarea</Label>
            <Input
              id="mission-title"
              maxLength={100}
              placeholder="Ej. Enviar borrador, entrenar 40 min, pagar servicio..."
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError(null);
              }}
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="mission-desc">Notas (opcional)</Label>
            <Textarea
              id="mission-desc"
              rows={2}
              maxLength={500}
              placeholder="Detalles útiles para completar esta tarea..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label>Prioridad (Matriz Eisenhower)</Label>
            <div className="grid grid-cols-2 gap-1.5">
              {EISENHOWER_ORDER.map((q) => {
                const meta = EISENHOWER_META[q];
                const active = quadrant === q;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuadrant(q)}
                    className={cn(
                      "flex min-w-0 flex-col items-start gap-0.5 rounded-xl border px-2.5 py-2 text-left transition-colors",
                      active
                        ? meta.badgeClass
                        : "border-border bg-muted/30 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", meta.dotClass)} />
                      {meta.shortLabel}
                    </span>
                    <span className="line-clamp-1 text-[10px] opacity-80">{meta.actionHint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 space-y-2">
            <Label className="text-xs">Modalidad de programación</Label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { key: "single", label: "Un día" },
                  { key: "range", label: "Varios días" },
                  { key: "custom", label: "Días específicos" },
                  { key: "repeat", label: "Repetitiva" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setScheduleMode(opt.key)}
                  className={cn(
                    "touch-manipulation rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                    scheduleMode === opt.key
                      ? "border-progress bg-progress/15 text-progress"
                      : "border-border bg-muted/30 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {scheduleMode === "single" && (
            <div className="grid min-w-0 grid-cols-2 gap-3">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="mission-date" className="inline-flex items-center gap-1.5 text-xs">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  Fecha
                </Label>
                <Input
                  id="mission-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="font-mono text-sm"
                />
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="mission-time" className="inline-flex items-center gap-1.5 text-xs">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                  Hora (opcional)
                </Label>
                <Input
                  id="mission-time"
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="font-mono text-sm"
                />
              </div>
            </div>
          )}

          {scheduleMode === "range" && (
            <div className="space-y-3">
              <div className="grid min-w-0 grid-cols-2 gap-3">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="mission-from" className="text-xs">
                    Desde
                  </Label>
                  <Input
                    id="mission-from"
                    type="date"
                    value={dueDate}
                    onChange={(e) => {
                      const nextFrom = e.target.value;
                      setDueDate(nextFrom);
                      if (nextFrom && endDate && endDate < nextFrom) {
                        setEndDate(nextFrom);
                      }
                    }}
                    className="font-mono text-sm"
                  />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="mission-to" className="text-xs">
                    Hasta
                  </Label>
                  <Input
                    id="mission-to"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="font-mono text-sm"
                  />
                </div>
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="mission-time-range" className="inline-flex items-center gap-1.5 text-xs">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                  Hora (opcional)
                </Label>
                <Input
                  id="mission-time-range"
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="font-mono text-sm"
                />
              </div>
            </div>
          )}

          {scheduleMode === "custom" && (
            <div className="space-y-3">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Label htmlFor="mission-custom-date" className="text-xs">
                    Agregar día
                  </Label>
                  <Input
                    id="mission-custom-date"
                    type="date"
                    value={customDateInput}
                    onChange={(e) => setCustomDateInput(e.target.value)}
                    className="font-mono text-sm"
                  />
                </div>
                <Button type="button" variant="outline" size="sm" onClick={handleAddCustomDate}>
                  <Plus className="h-4 w-4" />
                  Agregar
                </Button>
              </div>

              {customDates.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {customDates.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 rounded-full border border-progress/40 bg-progress/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-progress"
                    >
                      {d}
                      <button
                        type="button"
                        aria-label={`Quitar ${d}`}
                        onClick={() => handleRemoveCustomDate(d)}
                        className="rounded-full p-0.5 hover:bg-progress/20"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="mission-time-custom" className="inline-flex items-center gap-1.5 text-xs">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                  Hora (opcional)
                </Label>
                <Input
                  id="mission-time-custom"
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="font-mono text-sm"
                />
              </div>
            </div>
          )}

          {scheduleMode === "repeat" && (
            <div className="space-y-3">
              <div className="grid min-w-0 grid-cols-2 gap-3">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="mission-date-repeat" className="inline-flex items-center gap-1.5 text-xs">
                    <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                    Inicia el
                  </Label>
                  <Input
                    id="mission-date-repeat"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="font-mono text-sm"
                  />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="mission-time-repeat" className="inline-flex items-center gap-1.5 text-xs">
                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    Hora (opcional)
                  </Label>
                  <Input
                    id="mission-time-repeat"
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="mission-repeat" className="inline-flex items-center gap-1.5 text-xs">
                    <Repeat className="h-3.5 w-3.5 text-muted-foreground" />
                    Frecuencia
                  </Label>
                  <Select
                    value={repeatRule}
                    onValueChange={(v) => setRepeatRule(normalizeRepeatRule(v))}
                  >
                    <SelectTrigger id="mission-repeat" className="w-full min-w-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(["daily", "weekdays", "weekly", "monthly"] as RepeatRule[]).map((rule) => (
                        <SelectItem key={rule} value={rule}>
                          {REPEAT_LABELS[rule]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="mission-repeat-end" className="text-xs">
                    Repetir hasta (opcional)
                  </Label>
                  <Input
                    id="mission-repeat-end"
                    type="date"
                    value={repeatEndDate}
                    onChange={(e) => setRepeatEndDate(e.target.value)}
                    className="font-mono text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="min-w-0 space-y-3 rounded-xl border border-border/70 bg-muted/30 p-3">
            <div className="flex min-w-0 items-center justify-between gap-3">
              <Label
                htmlFor="mission-reminder"
                className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm font-medium"
              >
                <Bell className="h-4 w-4 shrink-0 text-midpoint" />
                <span className="truncate">Recordarme con notificación</span>
              </Label>
              <Switch
                id="mission-reminder"
                checked={reminderEnabled}
                onCheckedChange={(checked) => void handleToggleReminder(checked)}
              />
            </div>

            {reminderEnabled && (
              <div className="min-w-0 space-y-2 border-t border-border/60 pt-2.5">
                <Label htmlFor="mission-offset" className="text-xs text-muted-foreground">
                  ¿Cuándo avisar?
                </Label>
                <Select
                  value={String(reminderOffset)}
                  onValueChange={(val) => setReminderOffset(Number(val) || 0)}
                >
                  <SelectTrigger id="mission-offset" className="h-9 w-full min-w-0 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REMINDER_OFFSET_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {missingReminderPerms && permStatus && (
              <div className="space-y-2 rounded-lg border border-midpoint/40 bg-midpoint/10 p-2.5 text-xs">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-midpoint" />
                  Activa permisos para recibir notificaciones en Android
                </p>
                {!permStatus.notificationsAllowed && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Notificaciones</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-[11px]"
                      onClick={() =>
                        void requestMissionNotificationPermission().then(() =>
                          getNativeMissionReminderStatus().then(setPermStatus),
                        )
                      }
                    >
                      Permitir
                    </Button>
                  </div>
                )}
                {!permStatus.exactAlarmAllowed && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Alarmas exactas</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-[11px]"
                      onClick={() => void openMissionExactAlarmSettings()}
                    >
                      Activar
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-regress/50 bg-regress/10 px-3 py-2 text-xs font-medium text-regress"
            >
              {formError}
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="hero"
              disabled={busy}
              onMouseDown={(e) => e.preventDefault()}
              onTouchStart={(e) => e.stopPropagation()}
              onClick={() => void handleSave()}
            >
              {busy ? "Guardando..." : isEdit ? "Guardar cambios" : "Crear tarea"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}