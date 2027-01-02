import { ChevronLeft, ChevronRight, Sparkles, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { summarizeFocusSessions } from "@/lib/focus-breakdown";
import type { FocusSessionRow } from "@/lib/focus-api";
import { formatDurationLabel } from "@/lib/focus-timer";
import { localToday } from "@/lib/habit-engine";
import { HabitIcon } from "@/lib/habit-icons";
import type { HabitWithChecks } from "@/lib/habits-api";
import { cn } from "@/lib/utils";

type FocusRange = "day" | "week" | "month" | "year" | "all";

interface ChartBucket {
  label: string;
  tooltipTitle: string;
  minutes: number;
  seconds: number;
  count: number;
  isCurrent: boolean;
  sessions: FocusSessionRow[];
}

const RANGES: { key: FocusRange; label: string }[] = [
  { key: "day", label: "Hoy" },
  { key: "week", label: "Semana" },
  { key: "month", label: "Mes" },
  { key: "year", label: "Año" },
  { key: "all", label: "Todo" },
];

const WEEK_DAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MONTHS_SHORT = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

function formatAxisDuration(minutes: number): string {
  if (minutes <= 0) return "0m";
  if (minutes >= 60) {
    const h = minutes / 60;
    return `${Number.isInteger(h) ? h : h.toFixed(1)}h`;
  }
  return `${Math.round(minutes)}m`;
}

function formatMonthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString("es-MX", {
    month: "long",
    year: "numeric",
  });
}

function periodSummaryTitle(
  range: FocusRange,
  selectedMonthYear: number,
  selectedMonthIndex: number,
  selectedYear: number,
  minYear: number,
  maxYear: number,
): string {
  if (range === "day") return "Hoy";
  if (range === "week") return "Esta semana";
  if (range === "month") return formatMonthLabel(selectedMonthYear, selectedMonthIndex);
  if (range === "year") return `Año ${selectedYear}`;
  return minYear === maxYear ? `Historial (${minYear})` : `Historial (${minYear} – ${maxYear})`;
}

function tapHintForRange(range: FocusRange): string {
  if (range === "day") return "Toca una barra para ver el resumen de esa hora";
  if (range === "year") return "Toca un mes en la gráfica para ver su desglose";
  if (range === "all") return "Toca un año en la gráfica para ver su desglose";
  return "Toca un día en la gráfica para ver su desglose";
}

export function FocusChart({
  sessions,
  habits,
  today,
}: {
  sessions: FocusSessionRow[];
  habits: HabitWithChecks[];
  today: string;
}) {
  const [ty = 1970, tm = 1, td = 1] = today.split("-").map(Number);
  const currentMonthKey = ty * 12 + (tm - 1);

  const [range, setRange] = useState<FocusRange>("day");
  const [selectedMonthKey, setSelectedMonthKey] = useState<number>(currentMonthKey);
  const [selectedYear, setSelectedYear] = useState<number>(ty);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const lastTapRef = useRef<{ index: number; at: number }>({ index: -1, at: 0 });

  const habitsById = useMemo(() => new Map(habits.map((h) => [h.id, h] as const)), [habits]);

  const { minYear, maxYear, minMonthKey, maxMonthKey } = useMemo(() => {
    let earliestYear = ty;
    let earliestMonthKey = currentMonthKey;
    for (const s of sessions) {
      const d = new Date(s.completed_at);
      if (Number.isNaN(d.getTime())) continue;
      const y = d.getFullYear();
      const mk = y * 12 + d.getMonth();
      if (y < earliestYear) earliestYear = y;
      if (mk < earliestMonthKey) earliestMonthKey = mk;
    }
    return {
      minYear: earliestYear,
      maxYear: ty,
      minMonthKey: earliestMonthKey,
      maxMonthKey: currentMonthKey,
    };
  }, [sessions, ty, currentMonthKey]);

  const activeMonthKey = Math.max(minMonthKey, Math.min(maxMonthKey, selectedMonthKey));
  const activeMonthYear = Math.floor(activeMonthKey / 12);
  const activeMonthIndex = activeMonthKey % 12;
  const activeYear = Math.max(minYear, Math.min(maxYear, selectedYear));

  const { buckets, periodSessions, totalSeconds, totalCount } = useMemo(() => {
    const todayDate = new Date(ty, tm - 1, td);
    const currentHour = new Date().getHours();

    if (range === "day") {
      const list: ChartBucket[] = Array.from({ length: 24 }, (_, hour) => ({
        label: `${String(hour).padStart(2, "0")}h`,
        tooltipTitle: `${String(hour).padStart(2, "0")}:00 – ${String(hour).padStart(2, "0")}:59`,
        minutes: 0,
        seconds: 0,
        count: 0,
        isCurrent: hour === currentHour,
        sessions: [],
      }));
      const matched: FocusSessionRow[] = [];

      for (const s of sessions) {
        const d = new Date(s.completed_at);
        if (localToday(d) !== today) continue;
        matched.push(s);
        const h = d.getHours();
        const bucket = list[h];
        if (bucket) {
          bucket.seconds += s.duration_seconds;
          bucket.count += 1;
          bucket.sessions.push(s);
        }
      }

      let sumSec = 0;
      let sumCount = 0;
      for (const b of list) {
        b.minutes = Math.round((b.seconds / 60) * 10) / 10;
        sumSec += b.seconds;
        sumCount += b.count;
      }

      return { buckets: list, periodSessions: matched, totalSeconds: sumSec, totalCount: sumCount };
    }

    if (range === "week") {
      const mondayOffset = (todayDate.getDay() + 6) % 7;
      const monday = new Date(ty, tm - 1, td - mondayOffset);
      const dayKeys: string[] = [];
      const list: ChartBucket[] = WEEK_DAYS.map((name, idx) => {
        const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
        const key = localToday(d);
        dayKeys.push(key);
        return {
          label: name,
          tooltipTitle: d.toLocaleDateString("es-MX", {
            weekday: "long",
            day: "numeric",
            month: "short",
          }),
          minutes: 0,
          seconds: 0,
          count: 0,
          isCurrent: key === today,
          sessions: [],
        };
      });

      const indexByKey = new Map(dayKeys.map((k, i) => [k, i] as const));
      const matched: FocusSessionRow[] = [];
      for (const s of sessions) {
        const key = localToday(new Date(s.completed_at));
        const idx = indexByKey.get(key);
        if (idx !== undefined && list[idx]) {
          matched.push(s);
          list[idx]!.seconds += s.duration_seconds;
          list[idx]!.count += 1;
          list[idx]!.sessions.push(s);
        }
      }

      let sumSec = 0;
      let sumCount = 0;
      for (const b of list) {
        b.minutes = Math.round((b.seconds / 60) * 10) / 10;
        sumSec += b.seconds;
        sumCount += b.count;
      }

      return { buckets: list, periodSessions: matched, totalSeconds: sumSec, totalCount: sumCount };
    }

    if (range === "month") {
      const isCurrentMonth = activeMonthYear === ty && activeMonthIndex === tm - 1;
      const daysInMonth = new Date(activeMonthYear, activeMonthIndex + 1, 0).getDate();
      const list: ChartBucket[] = Array.from({ length: daysInMonth }, (_, i) => {
        const dayNum = i + 1;
        const d = new Date(activeMonthYear, activeMonthIndex, dayNum);
        return {
          label: String(dayNum),
          tooltipTitle: d.toLocaleDateString("es-MX", {
            day: "numeric",
            month: "long",
            year: "numeric",
          }),
          minutes: 0,
          seconds: 0,
          count: 0,
          isCurrent: isCurrentMonth && dayNum === td,
          sessions: [],
        };
      });

      const matched: FocusSessionRow[] = [];
      for (const s of sessions) {
        const d = new Date(s.completed_at);
        if (d.getFullYear() !== activeMonthYear || d.getMonth() !== activeMonthIndex) continue;
        matched.push(s);
        const idx = d.getDate() - 1;
        if (list[idx]) {
          list[idx]!.seconds += s.duration_seconds;
          list[idx]!.count += 1;
          list[idx]!.sessions.push(s);
        }
      }

      let sumSec = 0;
      let sumCount = 0;
      for (const b of list) {
        b.minutes = Math.round((b.seconds / 60) * 10) / 10;
        sumSec += b.seconds;
        sumCount += b.count;
      }

      return { buckets: list, periodSessions: matched, totalSeconds: sumSec, totalCount: sumCount };
    }

    if (range === "year") {
      const isCurrentYear = activeYear === ty;
      const list: ChartBucket[] = MONTHS_SHORT.map((name, idx) => {
        const monthDate = new Date(activeYear, idx, 1);
        return {
          label: name,
          tooltipTitle: monthDate.toLocaleDateString("es-MX", { month: "long", year: "numeric" }),
          minutes: 0,
          seconds: 0,
          count: 0,
          isCurrent: isCurrentYear && idx === tm - 1,
          sessions: [],
        };
      });

      const matched: FocusSessionRow[] = [];
      for (const s of sessions) {
        const d = new Date(s.completed_at);
        if (d.getFullYear() !== activeYear) continue;
        matched.push(s);
        const idx = d.getMonth();
        if (list[idx]) {
          list[idx]!.seconds += s.duration_seconds;
          list[idx]!.count += 1;
          list[idx]!.sessions.push(s);
        }
      }

      let sumSec = 0;
      let sumCount = 0;
      for (const b of list) {
        b.minutes = Math.round((b.seconds / 60) * 10) / 10;
        sumSec += b.seconds;
        sumCount += b.count;
      }

      return { buckets: list, periodSessions: matched, totalSeconds: sumSec, totalCount: sumCount };
    }

    // all (grouped by year)
    const yearsCount = Math.max(1, maxYear - minYear + 1);
    const list: ChartBucket[] = Array.from({ length: yearsCount }, (_, i) => {
      const y = minYear + i;
      return {
        label: String(y),
        tooltipTitle: `Año ${y}`,
        minutes: 0,
        seconds: 0,
        count: 0,
        isCurrent: y === ty,
        sessions: [],
      };
    });

    const matched: FocusSessionRow[] = [];
    for (const s of sessions) {
      const d = new Date(s.completed_at);
      if (Number.isNaN(d.getTime())) continue;
      const idx = d.getFullYear() - minYear;
      if (list[idx]) {
        matched.push(s);
        list[idx]!.seconds += s.duration_seconds;
        list[idx]!.count += 1;
        list[idx]!.sessions.push(s);
      }
    }

    let sumSec = 0;
    let sumCount = 0;
    for (const b of list) {
      b.minutes = Math.round((b.seconds / 60) * 10) / 10;
      sumSec += b.seconds;
      sumCount += b.count;
    }

    return { buckets: list, periodSessions: matched, totalSeconds: sumSec, totalCount: sumCount };
  }, [range, sessions, today, ty, tm, td, activeMonthYear, activeMonthIndex, activeYear, minYear, maxYear]);

  const activeBucket =
    selectedIndex !== null && buckets[selectedIndex] ? buckets[selectedIndex]! : null;

  const breakdown = useMemo(
    () => summarizeFocusSessions(activeBucket ? activeBucket.sessions : periodSessions, habitsById),
    [activeBucket, periodSessions, habitsById],
  );

  const maxEntrySeconds = breakdown.entries[0]?.totalSeconds ?? 0;

  const handleRangeChange = (next: FocusRange) => {
    setRange(next);
    setSelectedIndex(null);
  };

  const handleSelectBucket = (index: number | undefined) => {
    if (typeof index !== "number" || !buckets[index]) return;
    const now = performance.now();
    if (lastTapRef.current.index === index && now - lastTapRef.current.at < 40) {
      return;
    }
    lastTapRef.current = { index, at: now };
    setSelectedIndex((prev) => (prev === index ? null : index));
  };

  return (
    <section className="mt-6 rounded-2xl border bg-card p-5 shadow-card">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Enfoque acumulado
          </p>
          <div className="mt-1 flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-bold text-progress sm:text-3xl">
              {totalSeconds > 0 ? formatDurationLabel(totalSeconds) : "0 min"}
            </span>
            <span className="text-xs text-muted-foreground">
              {totalCount === 1 ? "1 sesión" : `${totalCount} sesiones`}
            </span>
          </div>
        </div>
        <div className="flex w-full rounded-xl border bg-muted/60 p-1 sm:w-auto">
          {RANGES.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => handleRangeChange(item.key)}
              className={cn(
                "flex-1 touch-manipulation whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors sm:flex-initial sm:px-3",
                range === item.key
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {(range === "month" || range === "year") && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/30 px-2 py-1.5">
          <button
            type="button"
            disabled={range === "month" ? activeMonthKey <= minMonthKey : activeYear <= minYear}
            onClick={() => {
              setSelectedIndex(null);
              if (range === "month") {
                setSelectedMonthKey(Math.max(minMonthKey, activeMonthKey - 1));
              } else {
                setSelectedYear(Math.max(minYear, activeYear - 1));
              }
            }}
            aria-label={range === "month" ? "Mes anterior" : "Año anterior"}
            className="flex h-7 w-7 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <span className="truncate text-xs font-semibold capitalize text-foreground">
            {range === "month" ? formatMonthLabel(activeMonthYear, activeMonthIndex) : activeYear}
          </span>

          <button
            type="button"
            disabled={range === "month" ? activeMonthKey >= maxMonthKey : activeYear >= maxYear}
            onClick={() => {
              setSelectedIndex(null);
              if (range === "month") {
                setSelectedMonthKey(Math.min(maxMonthKey, activeMonthKey + 1));
              } else {
                setSelectedYear(Math.min(maxYear, activeYear + 1));
              }
            }}
            aria-label={range === "month" ? "Mes siguiente" : "Año siguiente"}
            className="flex h-7 w-7 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mt-5 h-56 w-full sm:h-64" data-no-swipe>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={buckets}
            margin={{ top: 8, right: 6, bottom: 0, left: 0 }}
            className="cursor-pointer"
            onClick={(state) => handleSelectBucket(state?.activeTooltipIndex)}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.5} />
            <XAxis
              dataKey="label"
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              axisLine={{ stroke: "var(--border)" }}
              tickLine={false}
              minTickGap={range === "day" || range === "month" ? 16 : 4}
            />
            <YAxis
              allowDecimals={false}
              tickFormatter={formatAxisDuration}
              tick={{
                fill: "var(--muted-foreground)",
                fontSize: 11,
                fontFamily: "var(--font-mono)",
              }}
              axisLine={false}
              tickLine={false}
              width={48}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.35 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0]!.payload as ChartBucket;
                return (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-card">
                    <div className="font-semibold capitalize">{row.tooltipTitle}</div>
                    <div className="mt-1 font-mono font-semibold text-progress">
                      {row.seconds > 0 ? formatDurationLabel(row.seconds) : "0 min"}
                    </div>
                    <div className="text-muted-foreground">
                      {row.count === 1 ? "1 sesión" : `${row.count} sesiones`}
                    </div>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="minutes"
              radius={[6, 6, 0, 0]}
              maxBarSize={36}
              onClick={(_, index) => handleSelectBucket(index)}
            >
              {buckets.map((entry, idx) => {
                const isSelected = selectedIndex === idx;
                const hasSelection = selectedIndex !== null;
                const fill = isSelected
                  ? "var(--progress)"
                  : entry.isCurrent
                    ? "var(--progress)"
                    : "var(--midpoint)";
                const fillOpacity =
                  entry.seconds > 0
                    ? isSelected
                      ? 1
                      : hasSelection
                        ? 0.38
                        : entry.isCurrent
                          ? 1
                          : 0.78
                    : isSelected
                      ? 0.35
                      : 0.15;

                return (
                  <Cell
                    key={`${entry.label}-${idx}`}
                    fill={fill}
                    fillOpacity={fillOpacity}
                    stroke={isSelected ? "var(--foreground)" : undefined}
                    strokeWidth={isSelected ? 1.5 : 0}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Grouped summary for selected bar (day/month/hour) or current period */}
      <div className="mt-5 border-t border-border/70 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold capitalize text-foreground">
              {activeBucket
                ? `Resumen · ${activeBucket.tooltipTitle}`
                : `Resumen · ${periodSummaryTitle(
                    range,
                    activeMonthYear,
                    activeMonthIndex,
                    activeYear,
                    minYear,
                    maxYear,
                  )}`}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {activeBucket
                ? breakdown.totalSeconds > 0
                  ? `${formatDurationLabel(breakdown.totalSeconds)} acumulados en ${
                      breakdown.totalSessions === 1
                        ? "1 sesión"
                        : `${breakdown.totalSessions} sesiones`
                    }`
                  : "Sin sesiones registradas en esta selección"
                : tapHintForRange(range)}
            </p>
          </div>
          {activeBucket && (
            <button
              type="button"
              onClick={() => setSelectedIndex(null)}
              className="inline-flex shrink-0 cursor-pointer touch-manipulation items-center gap-1 rounded-full border border-border bg-muted/50 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="h-3 w-3" />
              Ver todo
            </button>
          )}
        </div>

        {breakdown.entries.length > 0 && (
          <ul className="mt-3 space-y-2.5">
            {breakdown.entries.map((entry) => {
              const pct =
                maxEntrySeconds > 0
                  ? Math.max(8, Math.round((entry.totalSeconds / maxEntrySeconds) * 100))
                  : 0;
              return (
                <li
                  key={entry.key}
                  className="rounded-xl border border-border/60 bg-background/40 px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-progress">
                        {entry.icon ? (
                          <HabitIcon name={entry.icon} className="h-4 w-4" />
                        ) : (
                          <Sparkles className="h-4 w-4 text-midpoint" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {entry.title}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {entry.sessionCount === 1
                            ? "1 sesión"
                            : `${entry.sessionCount} sesiones acumuladas`}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-progress/30 bg-progress/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-progress">
                      {formatDurationLabel(entry.totalSeconds)}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted/60">
                    <div
                      className="h-full rounded-full bg-progress/80 transition-[width] duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
