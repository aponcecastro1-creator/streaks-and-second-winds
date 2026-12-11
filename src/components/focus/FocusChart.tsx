import { useMemo, useState } from "react";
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
import type { FocusSessionRow } from "@/lib/focus-api";
import { formatDurationLabel } from "@/lib/focus-timer";
import { localToday } from "@/lib/habit-engine";
import { cn } from "@/lib/utils";

type FocusRange = "day" | "week" | "month" | "year";

interface ChartBucket {
  label: string;
  tooltipTitle: string;
  minutes: number;
  seconds: number;
  count: number;
  isCurrent: boolean;
}

const RANGES: { key: FocusRange; label: string }[] = [
  { key: "day", label: "Hoy" },
  { key: "week", label: "Semana" },
  { key: "month", label: "Mes" },
  { key: "year", label: "Año" },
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

export function FocusChart({
  sessions,
  today,
}: {
  sessions: FocusSessionRow[];
  today: string;
}) {
  const [range, setRange] = useState<FocusRange>("day");

  const { buckets, totalSeconds, totalCount } = useMemo(() => {
    const [ty = 1970, tm = 1, td = 1] = today.split("-").map(Number);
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
      }));

      for (const s of sessions) {
        const d = new Date(s.completed_at);
        if (localToday(d) !== today) continue;
        const h = d.getHours();
        const bucket = list[h];
        if (bucket) {
          bucket.seconds += s.duration_seconds;
          bucket.count += 1;
        }
      }

      let sumSec = 0;
      let sumCount = 0;
      for (const b of list) {
        b.minutes = Math.round((b.seconds / 60) * 10) / 10;
        sumSec += b.seconds;
        sumCount += b.count;
      }
      return { buckets: list, totalSeconds: sumSec, totalCount: sumCount };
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
        };
      });

      const indexByKey = new Map(dayKeys.map((k, i) => [k, i] as const));
      for (const s of sessions) {
        const key = localToday(new Date(s.completed_at));
        const idx = indexByKey.get(key);
        if (idx !== undefined && list[idx]) {
          list[idx]!.seconds += s.duration_seconds;
          list[idx]!.count += 1;
        }
      }

      let sumSec = 0;
      let sumCount = 0;
      for (const b of list) {
        b.minutes = Math.round((b.seconds / 60) * 10) / 10;
        sumSec += b.seconds;
        sumCount += b.count;
      }
      return { buckets: list, totalSeconds: sumSec, totalCount: sumCount };
    }

    if (range === "month") {
      const daysInMonth = new Date(ty, tm, 0).getDate();
      const list: ChartBucket[] = Array.from({ length: daysInMonth }, (_, i) => {
        const dayNum = i + 1;
        const d = new Date(ty, tm - 1, dayNum);
        return {
          label: String(dayNum),
          tooltipTitle: d.toLocaleDateString("es-MX", {
            day: "numeric",
            month: "long",
          }),
          minutes: 0,
          seconds: 0,
          count: 0,
          isCurrent: dayNum === td,
        };
      });

      for (const s of sessions) {
        const d = new Date(s.completed_at);
        if (d.getFullYear() !== ty || d.getMonth() !== tm - 1) continue;
        const idx = d.getDate() - 1;
        if (list[idx]) {
          list[idx]!.seconds += s.duration_seconds;
          list[idx]!.count += 1;
        }
      }

      let sumSec = 0;
      let sumCount = 0;
      for (const b of list) {
        b.minutes = Math.round((b.seconds / 60) * 10) / 10;
        sumSec += b.seconds;
        sumCount += b.count;
      }
      return { buckets: list, totalSeconds: sumSec, totalCount: sumCount };
    }

    // year
    const list: ChartBucket[] = MONTHS_SHORT.map((name, idx) => ({
      label: name,
      tooltipTitle: `${name} ${ty}`,
      minutes: 0,
      seconds: 0,
      count: 0,
      isCurrent: idx === tm - 1,
    }));

    for (const s of sessions) {
      const d = new Date(s.completed_at);
      if (d.getFullYear() !== ty) continue;
      const idx = d.getMonth();
      if (list[idx]) {
        list[idx]!.seconds += s.duration_seconds;
        list[idx]!.count += 1;
      }
    }

    let sumSec = 0;
    let sumCount = 0;
    for (const b of list) {
      b.minutes = Math.round((b.seconds / 60) * 10) / 10;
      sumSec += b.seconds;
      sumCount += b.count;
    }
    return { buckets: list, totalSeconds: sumSec, totalCount: sumCount };
  }, [range, sessions, today]);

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
              onClick={() => setRange(item.key)}
              className={cn(
                "flex-1 touch-manipulation rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:flex-initial",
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

      <div className="mt-5 h-56 w-full sm:h-64" data-no-swipe>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={buckets} margin={{ top: 8, right: 6, bottom: 0, left: -14 }}>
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
              width={44}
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
            <Bar dataKey="minutes" radius={[6, 6, 0, 0]} maxBarSize={36}>
              {buckets.map((entry, idx) => (
                <Cell
                  key={`${entry.label}-${idx}`}
                  fill={entry.isCurrent ? "var(--progress)" : "var(--midpoint)"}
                  fillOpacity={entry.seconds > 0 ? (entry.isCurrent ? 1 : 0.78) : 0.15}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}