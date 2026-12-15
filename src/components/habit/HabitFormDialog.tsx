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
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_GOAL_DAYS,
  GOAL_PRESETS,
  MAX_GOAL_DAYS,
  MIN_GOAL_DAYS,
} from "@/lib/habit-defaults";
import { HABIT_ICONS } from "@/lib/habit-icons";
import {
  useCreateHabit,
  useUpdateHabit,
  type HabitFormValues,
  type HabitRow,
} from "@/lib/habits-api";
import { cn } from "@/lib/utils";
import { TugTrack } from "./TugTrack";

const EMPTY: HabitFormValues = {
  name: "",
  identity_label: "",
  counterpart_label: "",
  goal_days: DEFAULT_GOAL_DAYS,
  icon: "music",
  consequences: "",
};

interface Props {
  trigger: ReactNode;
  habit?: HabitRow;
  onCreated?: (id: string) => void;
}

export function HabitFormDialog({ trigger, habit, onCreated }: Props) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<HabitFormValues>(EMPTY);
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
          }
        : EMPTY,
    );
  }, [open, habit]);

  const set = <K extends keyof HabitFormValues>(key: K, v: HabitFormValues[K]) =>
    setValues((s) => ({ ...s, [key]: v }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean: HabitFormValues = {
      name: values.name.trim().slice(0, 80),
      identity_label: values.identity_label.trim().slice(0, 80),
      counterpart_label: values.counterpart_label.trim().slice(0, 80),
      goal_days: Math.round(values.goal_days),
      icon: values.icon,
      consequences: values.consequences?.trim().slice(0, 1000) || null,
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
      if (isEdit && habit) {
        await update.mutateAsync({ id: habit.id, values: clean });
        toast.success("Hábito actualizado");
      } else {
        const row = await create.mutateAsync(clean);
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
