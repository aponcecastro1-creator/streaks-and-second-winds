import { cn } from "@/lib/utils";
import { clampValue, type HabitRiskLevel } from "@/lib/habit-engine";
import { signed } from "@/lib/format";

interface TugTrackProps {
  value: number;
  goal: number;
  identityLabel: string;
  counterpartLabel: string;
  size?: "sm" | "lg";
  showLabels?: boolean;
  pending?: boolean;
  riskLevel?: HabitRiskLevel;
}

/**
 * The balance: counterpart (−goal) on the left, identity (+goal) on the right,
 * midpoint in the center. The marker shows where the habit currently stands.
 */
export function TugTrack({
  value,
  goal,
  identityLabel,
  counterpartLabel,
  size = "sm",
  showLabels = true,
  pending = false,
  riskLevel = "none",
}: TugTrackProps) {
  const v = clampValue(value, goal);
  const pct = ((v + goal) / (2 * goal)) * 100;
  const positive = v > 0;
  const negative = v < 0;
  const lg = size === "lg";
  const isWarning = riskLevel === "warning";
  const isDanger = riskLevel === "danger";
  const isAlert = isWarning || isDanger;

  return (
    <div className="w-full">
      {showLabels && (
        <div
          className={cn(
            "mb-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-end gap-3",
            lg ? "text-sm" : "text-xs",
          )}
        >
          <div className="min-w-0">
            <div className="truncate font-mono text-[10px] uppercase tracking-widest text-regress/80">
              −{goal} · peor versión
            </div>
            <div
              className={cn(
                "font-semibold text-regress",
                lg ? "text-base [overflow-wrap:anywhere]" : "truncate",
              )}
              title={counterpartLabel}
            >
              {counterpartLabel}
            </div>
          </div>
          <div className="min-w-0 text-right">
            <div className="truncate font-mono text-[10px] uppercase tracking-widest text-progress/80">
              +{goal} · mejor versión
            </div>
            <div
              className={cn(
                "font-semibold text-progress",
                lg ? "text-base [overflow-wrap:anywhere]" : "truncate",
              )}
              title={identityLabel}
            >
              {identityLabel}
            </div>
          </div>
        </div>
      )}

      <div className={cn("relative", lg ? "py-5" : "py-3")}>
        <div className={cn("relative w-full rounded-full bg-track", lg ? "h-4" : "h-2.5")}>
          <div className="absolute inset-y-0 left-0 w-1/2 rounded-l-full bg-regress/10" />
          <div className="absolute inset-y-0 right-0 w-1/2 rounded-r-full bg-progress/10" />

          {positive && (
            <div
              className="absolute inset-y-0 overflow-hidden rounded-r-full bg-gradient-progress transition-all duration-700 ease-out"
              style={{ left: "50%", width: `${pct - 50}%` }}
            >
              {isWarning && (
                <div className="absolute inset-y-0 right-0 w-2/3 bg-gradient-to-l from-midpoint/85 to-transparent" />
              )}
              {isDanger && (
                <div className="absolute inset-y-0 right-0 w-2/3 bg-gradient-to-l from-regress/90 to-transparent" />
              )}
            </div>
          )}
          {negative && (
            <div
              className="absolute inset-y-0 rounded-l-full bg-gradient-regress transition-all duration-700 ease-out"
              style={{ left: `${pct}%`, width: `${50 - pct}%` }}
            />
          )}

          {/* Half-way ticks */}
          {[25, 75].map((t) => (
            <div
              key={t}
              className="absolute top-1/2 h-[160%] w-px -translate-y-1/2 bg-foreground/20"
              style={{ left: `${t}%` }}
            />
          ))}

          {/* Midpoint */}
          <div
            className={cn(
              "absolute left-1/2 top-1/2 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-midpoint",
              lg ? "h-10" : "h-6",
            )}
          />

          {/* Marker */}
          <div
            className={cn(
              "absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-background font-mono font-bold transition-all duration-700 ease-out",
              lg ? "h-11 min-w-11 px-1.5 text-sm" : "h-7 min-w-7 px-1 text-[11px]",
              positive && !isAlert && "bg-progress text-progress-foreground shadow-glow-progress",
              (negative || isDanger) && "bg-regress text-regress-foreground shadow-glow-regress",
              ((!positive && !negative && !isDanger) || isWarning) &&
                "bg-midpoint text-midpoint-foreground shadow-glow-midpoint",
              pending && "animate-pulse-ring",
            )}
            style={{ left: `${pct}%` }}
          >
            {signed(v)}
          </div>
        </div>
      </div>

      {lg && (
        <div className="relative mt-1 h-5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          <span className="absolute -translate-x-1/2" style={{ left: "25%" }}>
            −{Math.ceil(goal / 2)}
          </span>
          <span className="absolute -translate-x-1/2 text-midpoint" style={{ left: "50%" }}>
            punto medio
          </span>
          <span className="absolute -translate-x-1/2" style={{ left: "75%" }}>
            +{Math.ceil(goal / 2)}
          </span>
        </div>
      )}
    </div>
  );
}