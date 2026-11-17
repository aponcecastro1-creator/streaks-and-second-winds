import { cn } from "@/lib/utils";
import type { PhaseInfo } from "@/lib/habit-engine";

export function PhaseBadge({ phase, className }: { phase: PhaseInfo; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        phase.tone === "progress" && "border-progress/30 bg-progress/10 text-progress",
        phase.tone === "regress" && "border-regress/30 bg-regress/10 text-regress",
        phase.tone === "midpoint" && "border-midpoint/30 bg-midpoint/10 text-midpoint",
        className,
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          phase.tone === "progress" && "bg-progress",
          phase.tone === "regress" && "bg-regress",
          phase.tone === "midpoint" && "bg-midpoint",
        )}
      />
      {phase.label}
    </span>
  );
}
