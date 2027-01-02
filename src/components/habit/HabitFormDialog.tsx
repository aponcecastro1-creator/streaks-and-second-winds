import { Bell, ShieldCheck } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_GOAL_DAYS,
  GOAL_PRESETS,
  MAX_GOAL_DAYS,
  MIN_GOAL_DAYS,
} from "@/lib/habit-defaults";
import { HABIT_ICONS } from "@/lib/habit-icons";
import {
  DEFAULT_HABIT_PRIORITY,
  HABIT_PRIORITIES,
  getHabitPriorityMeta,
  normalizeHabitPriority,
} from "@/lib/habit-priority";
import {
  DEFAULT_REMINDER_TIME,
  isNotificationPermissionGranted,
  readHabitReminder,
  requestFriendlyNotificationPermission,
  saveHabitReminder,
} from "@/lib/habit-reminders";
import {
  useCreateHabit,
  useUpdateHabit,
  type HabitFormValues,
  type HabitRow,
} from "@/lib/habits-api";
import { getCurrentUserId } from "@/lib/offline-sync";
import { cn } from "@/lib/utils";
import { TugTrack } from "./TugTrack";

const EMPTY: HabitFormValues = {
  name: "",
  identity_label: "",
  counterpart_label: "",
  goal_days: DEFAULT_GOAL_DAYS,
  icon: "music",
  consequences: "",
  priority: DEFAULT_HABIT_PRIORITY,
};

interface Props {
  trigger: ReactNode;
  habit?: HabitRow;
  onCreated?: (id: string) => void;
}

export function HabitFormDialog({ trigger, habit, onCreated }: Props) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<HabitFormValues>(EMPTY);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState(DEFAULT_REMINDER_TIME);
  const [notifAllowed, setNotifAllowed] = useState(true);

  const create = useCreateHabit();
  const update = useUpdateHabit();
  const isEdit = !!habit;
  const busy = create.isPending || update.isPending;

  useEffect(() => {
    if (!open) return;
    setValues(
      habit
        ? {
            name: habit.name,
            identity_label: habit.identity_label,
            counterpart_label: habit.counterpart_label,
            goal_days: habit.goal_days,
            icon: habit.icon,
            consequences: habit.consequences ?? "",
            priority: normalizeHabitPriority(habit.priority),
          }
        : EMPTY,
    );

    if (habit) {
      const existing = readHabitReminder(habit.user_id, habit.id);
      setReminderEnabled(existing.enabled);
      setReminderTime(existing.time);
    } else {
      setReminderEnabled(false);
      setReminderTime(DEFAULT_REMINDER_TIME);
    }

    void isNotificationPermissionGranted().then(setNotifAllowed);
  }, [open, habit]);

  const set = <K extends keyof HabitFormValues>(key: K, v: HabitFormValues[K]) =>
    setValues((s) => ({ ...s, [key]: v }));

  const handleReminderToggle = async (checked: boolean) => {
    setReminderEnabled(checked);
    if (!checked) return;
    const alreadyGranted = await isNotificationPermissionGranted();
    if (alreadyGranted) {
      setNotifAllowed(true);
      return;
    }
    const granted = await requestFriendlyNotificationPermission();
    setNotifAllowed(granted);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean: HabitFormValues = {
      name: values.name.trim().slice(0, 80),
      identity_label: values.identity_label.trim().slice(0, 80),
      counterpart_label: values.counterpart_label.trim().slice(0, 80),
      goal_days: Math.round(values.goal_days),
      icon: values.icon,
      consequences: values.consequences?.trim().slice(0, 1000) || null,
      priority: normalizeHabitPriority(values.priority),
    };

    if (!clean.name || !clean.identity_label || !clean.counterpart_label) {
      toast.error("Completa el hábito, la mejor versión y la peor versión.");
      return;
    }
    if (
      !Number.isFinite(clean.goal_days) ||
      clean.goal_days < MIN_GOAL_DAYS ||
      clean.goal_days > MAX_GOAL_DAYS
    ) {
      toast.error(`La mejor versión debe estar entre ${MIN_GOAL_DAYS} y ${MAX_GOAL_DAYS} días.`);
      return;
    }

    try {
      const userId = habit?.user_id ?? (await getCurrentUserId());
      if (isEdit && habit) {
        await update.mutateAsync({ id: habit.id, values: clean });
        if (userId) {
          saveHabitReminder(userId, habit.id, {
            enabled: reminderEnabled,
            time: reminderTime,
          });
        }
        toast.success("Hábito actualizado");
      } else {
        const row = await create.mutateAsync(clean);
        if (userId) {
          saveHabitReminder(userId, row.id, {
            enabled: reminderEnabled,
            time: reminderTime,
          });
        }
        toast.success("Hábito creado. Empiezas en el punto medio.");
        onCreated?.(row.id);
      }
      setOpen(false);
    } catch {
      toast.error("No se pudo guardar el hábito.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-xl overflow-x-hidden overflow-y-auto rounded-2xl">
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle className="font-display text-2xl">
            {isEdit ? "Editar hábito" : "Nuevo hábito"}
          </DialogTitle>
          <DialogDescription className="text-left">
            Define en quién te quieres convertir y en quién te convertirás si lo abandonas.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="min-w-0 space-y-5">
          <div className="min-w-0 space-y-2">
            <Label htmlFor="name">Hábito</Label>
            <Input
              id="name"
              placeholder="Practicar guitarra 20 minutos"
              value={values.name}
              onChange={(e) => set("name", e.target.value)}
              maxLength={80}
            />
          </div>

          <div className="min-w-0 space-y-2">
            <Label>Prioridad</Label>
            <div
              role="radiogroup"
              aria-label="Prioridad del hábito"
              className="grid grid-cols-3 gap-1.5"
            >
              {HABIT_PRIORITIES.map((option) => {
                const active = values.priority === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => set("priority", option.id)}
                    className={cn(
                      "min-w-0 cursor-pointer touch-manipulation rounded-full border px-2 py-2 text-center text-xs font-semibold transition-colors sm:text-sm",
                      active
                        ? option.activeClass
                        : "border-border bg-card/50 text-muted-foreground hover:border-foreground/25 hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              {getHabitPriorityMeta(values.priority).description}
            </p>
          </div>

          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="identity" className="text-progress">
                Mejor versión: en quién te conviertes
              </Label>
              <Input
                id="identity"
                placeholder="Saber tocar un instrumento"
                value={values.identity_label}
                onChange={(e) => set("identity_label", e.target.value)}
                maxLength={80}
              />
            </div>

            <div className="min-w-0 space-y-2">
              <Label htmlFor="counterpart" className="text-regress">
                Peor versión: si lo abandonas
              </Label>
              <Input
                id="counterpart"
                placeholder="Alguien sin talento musical"
                value={values.counterpart_label}
                onChange={(e) => set("counterpart_label", e.target.value)}
                maxLength={80}
              />
            </div>
          </div>

          <div className="min-w-0 space-y-2">
            <Label htmlFor="goal">Días para alcanzar la mejor versión (y la peor versión)</Label>
            <div className="flex flex-wrap items-center gap-2">
              {GOAL_PRESETS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => set("goal_days", g)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 font-mono text-sm transition-colors",
                    values.goal_days === g
                      ? "border-progress bg-progress/15 text-progress"
                      : "hover:border-foreground/30",
                  )}
                >
                  {g}
                </button>
              ))}
              <Input
                id="goal"
                type="number"
                min={MIN_GOAL_DAYS}
                max={MAX_GOAL_DAYS}
                value={values.goal_days}
                onChange={(e) => set("goal_days", Number(e.target.value))}
                className="w-24 font-mono"
              />
            </div>

            <div className="min-w-0 rounded-xl border bg-surface p-4">
              <TugTrack
                value={0}
                goal={Math.max(3, values.goal_days || 3)}
                identityLabel={values.identity_label || "Mejor versión"}
                counterpartLabel={values.counterpart_label || "Peor versión"}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Empiezas en el punto medio. {values.goal_days || "N"} días marcados te llevan a la
                mejor versión; {values.goal_days || "N"} días sin marcar te llevan a la peor
                versión.
              </p>
            </div>
          </div>

          {/* Recordatorio diario opcional */}
          <div className="min-w-0 space-y-3 rounded-xl border border-border/80 bg-muted/30 p-3.5">
            <div className="flex items-center justify-between gap-3">
              <Label
                htmlFor="habit-reminder-switch"
                className="flex min-w-0 cursor-pointer items-center gap-2 text-sm font-medium"
              >
                <Bell className="h-4 w-4 shrink-0 text-progress" />
                <span className="truncate">Recordatorio diario</span>
              </Label>
              <Switch
                id="habit-reminder-switch"
                checked={reminderEnabled}
                onCheckedChange={(checked) => void handleReminderToggle(checked)}
              />
            </div>

            {reminderEnabled && (
              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
                <Label htmlFor="habit-reminder-time" className="text-xs text-muted-foreground">
                  Hora del aviso
                </Label>
                <Input
                  id="habit-reminder-time"
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value || DEFAULT_REMINDER_TIME)}
                  className="h-9 w-36 font-mono text-sm"
                />
              </div>
            )}

            {reminderEnabled && !notifAllowed && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-midpoint/40 bg-midpoint/10 px-3 py-2 text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-midpoint" />
                  Activa las notificaciones para recibir este aviso.
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void requestFriendlyNotificationPermission().then(setNotifAllowed)
                  }
                  className="h-7 shrink-0 px-2.5 text-[11px]"
                >
                  Permitir
                </Button>
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-2">
            <Label>Icono</Label>
            <div className="grid grid-cols-4 gap-2 min-[380px]:grid-cols-6">
              {Object.entries(HABIT_ICONS).map(([key, { icon: Icon, label }]) => (
                <button
                  key={key}
                  type="button"
                  title={label}
                  aria-label={label}
                  onClick={() => set("icon", key)}
                  className={cn(
                    "flex aspect-square items-center justify-center rounded-lg border transition-colors",
                    values.icon === key
                      ? "border-progress bg-progress/15 text-progress"
                      : "text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                  )}
                >
                  <Icon className="h-5 w-5" />
                </button>
              ))}
            </div>
          </div>

          <div className="min-w-0 space-y-2">
            <Label htmlFor="consequences">Consecuencias de abandonarlo (opcional)</Label>
            <Textarea
              id="consequences"
              placeholder="Olvidaré los acordes, perderé la agilidad en los dedos y dejaré de disfrutar tocando con amigos…"
              value={values.consequences ?? ""}
              onChange={(e) => set("consequences", e.target.value)}
              maxLength={1000}
              rows={3}
            />
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="hero" disabled={busy}>
              {busy ? "Guardando…" : isEdit ? "Guardar cambios" : "Crear hábito"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}