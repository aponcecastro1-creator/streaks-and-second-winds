import { Check, Circle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { playCompletionSound, prepareCompletionSound } from "@/lib/completion-sound";
import { crossedMilestone, type HabitState } from "@/lib/habit-engine";
import { useToggleCheck, type HabitWithChecks } from "@/lib/habits-api";
import { triggerHaptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

interface Props {
  habit: HabitWithChecks;
  state: HabitState;
  today: string;
  size?: "default" | "lg" | "xl";
  className?: string;
}

export function CheckTodayButton({ habit, state, today, size = "default", className }: Props) {
  const toggle = useToggleCheck();
  const checked = state.checkedToday;

  const onClick = async () => {
    const before = state.value;
    const after = checked ? before : Math.min(state.goal, before + 1);
    if (!checked) {
      prepareCompletionSound();
      triggerHaptic(22);
    }

    try {
      await toggle.mutateAsync({ habitId: habit.id, date: today, checked });

      if (checked) {
        toast("Marca de hoy retirada", {
          description: "Si no marcas antes de medianoche, el hábito retrocederá un día.",
        });
        return;
      }
      playCompletionSound();
      const milestone = crossedMilestone(before, after, state.goal);
      if (milestone === "identity") {
        triggerHaptic([18, 50, 32]);
        toast.success(`¡Hábito establecido! Ya eres "${habit.identity_label}" 🏆`);
      } else if (before === state.goal) {
        toast.success("¡Mantienes tu Mejor versión!", {
          description: `${state.masteryDays + 1} ${state.masteryDays + 1 === 1 ? "día" : "días"} en la cima · ${habit.name}`,
        });
      } else if (milestone === "half") {
        toast.success("¡Mitad del camino superada!", {
          description: `Estás a ${state.goal - after} días de "${habit.identity_label}".`,
        });
      } else if (milestone === "midpoint-up") {
        toast.success("Cruzaste el punto medio", {
          description: "La balanza vuelve a inclinarse a tu favor.",
        });
      } else {
        toast.success(`+1 · ${habit.name}`, {
          description: `Te acercas a "${habit.identity_label}".`,
        });
      }
    } catch {
      toast.error("No se pudo guardar. Inténtalo de nuevo.");
    }
  };

  return (
    <Button
      variant={checked ? "progress-done" : "progress"}
      size={size}
      onClick={onClick}
      disabled={toggle.isPending}
      aria-pressed={checked}
      aria-busy={toggle.isPending}
      className={cn("gap-2", className)}
    >
      {checked ? <Check strokeWidth={3} /> : <Circle />}
      {checked ? "Hecho hoy" : "Marcar hoy"}
    </Button>
  );
}
