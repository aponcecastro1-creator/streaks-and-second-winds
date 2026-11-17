import { describePhase, PHASES, type PhaseInfo } from "@/lib/habit-engine";
import { cn } from "@/lib/utils";

export function PhaseLadder({
  current,
  identity,
  counterpart,
}: {
  current: PhaseInfo;
  identity: string;
  counterpart: string;
}) {
  const ordered = [...PHASES].reverse();
  return (
    <ol className="relative space-y-1.5">
      {ordered.map((p) => {
        const active = p.key === current.key;
        return (
          <li
            key={p.key}
            className={cn(
              "relative rounded-xl border px-4 py-2.5 transition-all",
              active ? "bg-surface" : "border-transparent opacity-55",
              active && p.tone === "progress" && "border-progress/50 shadow-glow-progress",
              active && p.tone === "regress" && "border-regress/50 shadow-glow-regress",
              active && p.tone === "midpoint" && "border-midpoint/50 shadow-glow-midpoint",
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    p.tone === "progress" && "bg-progress",
                    p.tone === "regress" && "bg-regress",
                    p.tone === "midpoint" && "bg-midpoint",
                  )}
                />
                <span className="text-sm font-semibold">
                  {p.key === "established" ? identity : p.key === "lost" ? counterpart : p.label}
                </span>
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {active ? "estás aquí" : p.range}
              </span>
            </div>
            {active && (
              <p className="mt-1 pl-[18px] text-xs text-muted-foreground">
                {describePhase(p.key, identity, counterpart)}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
