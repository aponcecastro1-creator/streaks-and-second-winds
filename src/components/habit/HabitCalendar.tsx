import { useMemo } from "react";
import { addDays, parseISODate, type DayStatus, type HabitState } from "@/lib/habit-engine";
import { formatDay } from "@/lib/format";
import { cn } from "@/lib/utils";

const WEEKS = 15;
const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"];

export function HabitCalendar({ state, today }: { state: HabitState; today: string }) {
  const statusByDate = useMemo(() => {
    const m = new Map<string, DayStatus>();
    for (const p of state.points) m.set(p.date, p.status);
    return m;
  }, [state.points]);

  const columns = useMemo(() => {
    const weekday = (new Date(parseISODate(today)).getUTCDay() + 6) % 7; // Monday = 0
    const gridStart = addDays(today, -weekday - 7 * (WEEKS - 1));
    return Array.from({ length: WEEKS }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => addDays(gridStart, w * 7 + d)),
    );
  }, [today]);

  return (
    <div>
      <div className="flex max-w-full gap-1.5 overflow-x-auto pb-1 [touch-action:pan-x_pan-y]">
        <div className="mr-1 flex flex-col gap-1.5">
          {WEEKDAYS.map((d) => (
            <div
              key={d}
              className="flex h-4 w-3 items-center font-mono text-[10px] text-muted-foreground sm:h-5"
            >
              {d}
            </div>
          ))}
        </div>
        {columns.map((week, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            {week.map((date) => {
              const status = statusByDate.get(date);
              const future = date > today;
              return (
                <div
                  key={date}
                  title={`${formatDay(date)} · ${
                    status === "checked"
                      ? "marcado (+1)"
                      : status === "missed"
                        ? "sin marcar (−1)"
                        : status === "pending"
                          ? "hoy: pendiente"
                          : future
                            ? "próximo"
                            : "antes de empezar"
                  }`}
                  className={cn(
                    "h-4 w-4 rounded-[4px] sm:h-5 sm:w-5",
                    status === "checked" && "bg-progress shadow-glow-progress",
                    status === "missed" && "bg-regress/70",
                    status === "pending" &&
                      "animate-pulse-ring border-2 border-midpoint bg-midpoint/20",
                    !status && !future && "bg-track/60",
                    !status && future && "border border-dashed border-border",
                  )}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
        <Legend className="bg-progress" label="Marcado · +1" />
        <Legend className="bg-regress/70" label="Sin marcar · −1" />
        <Legend className="border-2 border-midpoint bg-midpoint/20" label="Hoy pendiente" />
      </div>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-3 w-3 rounded-[3px]", className)} />
      {label}
    </span>
  );
}
