import { AlertTriangle, Check, Circle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { playCompletionSound, prepareCompletionSound } from "@/lib/completion-sound";
import { crossedMilestone, getHabitRiskInfo, type HabitState } from "@/lib/habit-engine";
import { useToggleCheck, type HabitWithChecks } from "@/lib/habits-api";
import { triggerHaptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

interface Props {
  habit: HabitWithChecks;
  state: HabitState;
  today: string;
  size?: "default" | "lg" | "xl";
  compact?: boolean;
  className?: string;
}

export function CheckTodayButton({
  habit,
  state,
  today,
  size = "default",
  compact = false,
  className,
}: Props) {
  const toggle = useToggleCheck();
  const checked = state.checkedToday;
  const risk = getHabitRiskInfo(state);
  const isWarning = !checked && risk.level === "warning";
  const isDanger = !checked && risk.level === "danger";

  const onClick = async () => {
    const before = state.value;
    const after = checked ? before : Math.min(state.goal, before + 1);
    if (!checked) {
      prepareCompletionSound();
      triggerHaptic(22);
    }

    try {
      await toggle.mutateAsync({ habitId: habit.id, date: today, checked });

      const toastDuration = 5000;
      if (checked) {
        toast("Marca de hoy retirada", {
          description: "Si no marcas antes de medianoche, el hábito retrocederá un día.",
          duration: toastDuration,
        });
        return;
      }
      playCompletionSound();
      const milestone = crossedMilestone(before, after, state.goal);
      if (milestone === "identity") {
        triggerHaptic([18, 50, 32]);
        toast.success(`¡Hábito establecido! Ya eres "${habit.identity_label}" 🏆`, {
          duration: toastDuration,
        });
      } else if (before === state.goal) {
        toast.success("¡Mantienes tu Mejor versión!", {
          description: `${state.masteryDays + 1} ${state.masteryDays + 1 === 1 ? "día" : "días"} en la cima · ${habit.name}`,
          duration: toastDuration,
        });
      } else if (milestone === "half") {
        toast.success("¡Mitad del camino superada!", {
          description: `Estás a ${state.goal - after} días de "${habit.identity_label}".`,
          duration: toastDuration,
        });
      } else if (milestone === "midpoint-up") {
        toast.success("Cruzaste el punto medio", {
          description: "La balanza vuelve a inclinarse a tu favor.",
          duration: toastDuration,
        });
      } else if (isDanger || isWarning) {
        toast.success(`¡Retomado! +1 · ${habit.name}`, {
          description: `Frenaste la caída y volviste a sumar hacia "${habit.identity_label}".`,
          duration: toastDuration,
        });
      } else {
        toast.success(`+1 · ${habit.name}`, {
          description: `Te acercas a "${habit.identity_label}".`,
          duration: toastDuration,
        });
      }
    } catch {
      toast.error("No se pudo guardar. Inténtalo de nuevo.");
    }
  };

  const variant = checked
    ? "progress-done"
    : isDanger
      ? "regress-alert"
      : isWarning
        ? "midpoint-alert"
        : "progress";

  const label = checked
    ? "Hecho hoy"
    : isDanger
      ? compact
        ? "Rescatar"
        : "Rescatar hoy"
      : isWarning
        ? compact
          ? "Retomar"
          : "Retomar hoy"
        : "Marcar hoy";

  return (
    <Button
      variant={variant}
      size={size}
      onClick={onClick}
      disabled={toggle.isPending}
      aria-pressed={checked}
      aria-busy={toggle.isPending}
      className={cn("gap-2", className)}
    >
      {checked ? (
        <Check strokeWidth={3} />
      ) : isDanger || isWarning ? (
        <AlertTriangle />
      ) : (
        <Circle />
      )}
      {label}
    </Button>
  );
}