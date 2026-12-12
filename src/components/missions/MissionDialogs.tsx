import { Bell, Calendar, Clock, Repeat, ShieldAlert, Target } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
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
import { localToday } from "@/lib/habit-engine";
import {
  EISENHOWER_META,
  EISENHOWER_ORDER,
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
  const [quadrant, setQuadrant] = useState<EisenhowerQuadrant>("q1");
  const [color, setColor] = useState<string>(OBJECTIVE_COLORS[0] ?? "#10b981");

  useEffect(() => {
    if (!open) return;
    if (objective) {
      setTitle(objective.title);
      setDescription(objective.description ?? "");
      setQuadrant(normalizeQuadrant(objective.quadrant));
      setColor(objective.color || OBJECTIVE_COLORS[0] || "#10b981");
    } else {
      setTitle("");
      setDescription("");
      setQuadrant("q1");
      setColor(OBJECTIVE_COLORS[0] ?? "#10b981");
    }
  }, [open, objective]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim().slice(0, 80);
    if (!cleanTitle) {
      toast.error("Escribe un nombre para el objetivo.");
      return;
    }
    const payload = {
      title: cleanTitle,
      description: description.trim().slice(0, 400) || null,
      quadrant,
      color,
      icon: "target",
    };

    try {
      if (isEdit && objective) {
        await updateObjective.mutateAsync({ id: objective.id, values: payload });
        toast.success("Objetivo actualizado.");
      } else {
        await createObjective.mutateAsync(payload);
        toast.success("Objetivo creado.");
      }
      onOpenChange(false);
    } catch {
      toast.error("No se pudo guardar el objetivo.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-md overflow-x-hidden overflow-y-auto rounded-2xl">
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle className="flex items-center gap-2">
            <Target className="h-4 w-4 shrink-0 text-progress" />
            <span className="truncate">{isEdit ? "Editar objetivo" : "Nuevo objetivo"}</span>
          </DialogTitle>
          <DialogDescription className="text-left">
            Agrupa tus misiones por objetivo y asigna su importancia en la matriz Eisenhower.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="min-w-0 space-y-4">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="obj-title">Nombre del objetivo</Label>
            <Input
              id="obj-title"
              maxLength={80}
              placeholder="Ej. Proyecto tesis, Salud física, Finanzas..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="obj-desc">Descripción (opcional)</Label>
            <Textarea
              id="obj-desc"
              rows={2}
              maxLength={400}
              placeholder="¿Qué quieres lograr con esta lista de misiones?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label>Nivel de importancia (Matriz Eisenhower)</Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {EISENHOWER_ORDER.map((q) => {
                const meta = EISENHOWER_META[q];
                const active = quadrant === q;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuadrant(q)}
                    className={cn(
                      "flex min-w-0 flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors",
                      active
                        ? meta.badgeClass
                        : "border-border bg-muted/30 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", meta.dotClass)} />
                      {meta.code} · {meta.label}
                    </span>
                    <span className="text-[11px] opacity-80">{meta.actionHint}</span>
                  </button>
                );
              })}
            </div>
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

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="hero" disabled={busy}>
              {busy ? "Guardando..." : isEdit ? "Guardar cambios" : "Crear objetivo"}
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

  const [objectiveId, setObjectiveId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState(localToday());
  const [dueTime, setDueTime] = useState("");
  const [repeatRule, setRepeatRule] = useState<RepeatRule>("none");
  const [repeatEndDate, setRepeatEndDate] = useState("");
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderOffset, setReminderOffset] = useState(0);
  const [permStatus, setPermStatus] = useState<MissionReminderStatus | null>(null);

  useEffect(() => {
    if (!open) return;
    if (mission) {
      setObjectiveId(mission.objective_id);
      setTitle(mission.title);
      setDescription(mission.description ?? "");
      setDueDate(mission.due_date);
      setDueTime(mission.due_time ?? "");
      setRepeatRule(normalizeRepeatRule(mission.repeat_rule));
      setRepeatEndDate(mission.repeat_end_date ?? "");
      setReminderEnabled(mission.reminder_enabled);
      setReminderOffset(mission.reminder_offset_minutes ?? 0);
    } else {
      const fallbackObj = defaultObjectiveId || objectives[0]?.id || "";
      setObjectiveId(fallbackObj);
      setTitle("");
      setDescription("");
      setDueDate(defaultDate || localToday());
      setDueTime("");
      setRepeatRule("none");
      setRepeatEndDate("");
      setReminderEnabled(false);
      setReminderOffset(0);
    }
    void getNativeMissionReminderStatus().then(setPermStatus);
  }, [open, mission, defaultObjectiveId, defaultDate, objectives]);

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

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    prepareCompletionSound();

    if (!objectiveId) {
      toast.error("Primero selecciona o crea un objetivo.");
      return;
    }
    const cleanTitle = title.trim().slice(0, 100);
    if (!cleanTitle) {
      toast.error("Escribe un nombre para la misión.");
      return;
    }
    if (!dueDate) {
      toast.error("Selecciona una fecha.");
      return;
    }
    const cleanTime = dueTime.trim() || null;
    if (reminderEnabled && !cleanTime) {
      toast.error("Elige una hora para poder activar el recordatorio.");
      return;
    }

    const payload = {
      objective_id: objectiveId,
      title: cleanTitle,
      description: description.trim().slice(0, 500) || null,
      due_date: dueDate,
      due_time: cleanTime,
      repeat_rule: repeatRule,
      repeat_end_date: repeatRule === "none" ? null : repeatEndDate.trim() || null,
      reminder_enabled: reminderEnabled,
      reminder_offset_minutes: reminderEnabled ? reminderOffset : 0,
    };

    try {
      if (isEdit && mission) {
        await updateMission.mutateAsync({ id: mission.id, values: payload });
        toast.success("Misión actualizada.");
      } else {
        await createMission.mutateAsync(payload);
        toast.success("Misión agregada.");
      }
      onOpenChange(false);
    } catch {
      toast.error("No se pudo guardar la misión.");
    }
  };

  const missingReminderPerms =
    reminderEnabled &&
    permStatus !== null &&
    (!permStatus.notificationsAllowed || !permStatus.exactAlarmAllowed);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-md overflow-x-hidden overflow-y-auto rounded-2xl">
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle className="truncate">{isEdit ? "Editar misión" : "Nueva misión"}</DialogTitle>
          <DialogDescription className="text-left">
            Asígnala a un objetivo, programa su repetición y activa recordatorios.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="min-w-0 space-y-4">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="mission-objective">Objetivo ligado</Label>
            <Select value={objectiveId} onValueChange={setObjectiveId}>
              <SelectTrigger id="mission-objective" className="w-full min-w-0">
                <SelectValue placeholder="Selecciona un objetivo" />
              </SelectTrigger>
              <SelectContent>
                {objectives.map((obj) => {
                  const q = normalizeQuadrant(obj.quadrant);
                  return (
                    <SelectItem key={obj.id} value={obj.id}>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: obj.color }}
                        />
                        <span className="font-mono text-[11px] opacity-80">
                          {EISENHOWER_META[q].code}
                        </span>
                        <span className="truncate">{obj.title}</span>
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="mission-title">Misión</Label>
            <Input
              id="mission-title"
              maxLength={100}
              placeholder="Ej. Enviar borrador, entrenar 40 min, pagar servicio..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="mission-desc">Notas (opcional)</Label>
            <Textarea
              id="mission-desc"
              rows={2}
              maxLength={500}
              placeholder="Detalles útiles para completar esta misión..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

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

          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="mission-repeat" className="inline-flex items-center gap-1.5 text-xs">
                <Repeat className="h-3.5 w-3.5 text-muted-foreground" />
                Repetición
              </Label>
              <Select
                value={repeatRule}
                onValueChange={(v) => setRepeatRule(normalizeRepeatRule(v))}
              >
                <SelectTrigger id="mission-repeat" className="w-full min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(REPEAT_LABELS) as RepeatRule[]).map((rule) => (
                    <SelectItem key={rule} value={rule}>
                      {REPEAT_LABELS[rule]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {repeatRule !== "none" && (
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="mission-repeat-end" className="text-xs">
                  Repetir hasta (opcional)
                </Label>
                <Input
                  id="mission-repeat-end"
                  type="date"
                  min={dueDate}
                  value={repeatEndDate}
                  onChange={(e) => setRepeatEndDate(e.target.value)}
                  className="font-mono text-sm"
                />
              </div>
            )}
          </div>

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

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="hero" disabled={busy || objectives.length === 0}>
              {busy ? "Guardando..." : isEdit ? "Guardar cambios" : "Crear misión"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}