import { useId, useMemo } from "react";
import {
  Area,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { addDays, clampValue, type HabitState } from "@/lib/habit-engine";
import { formatDay, formatShort, signed } from "@/lib/format";

interface Row {
  date: string;
  value?: number;
  continue?: number;
  abandon?: number;
}

interface Props {
  state: HabitState;
  today: string;
  identityLabel: string;
  counterpartLabel: string;
}

const chartLabel = (label: string) => (label.length > 34 ? `${label.slice(0, 33)}…` : label);

export function HabitChart({ state, today, identityLabel, counterpartLabel }: Props) {
  const gid = useId().replace(/:/g, "");
  const { value, goal } = state;

  const data = useMemo<Row[]>(() => {
    const rows: Row[] = state.points.map((p) => ({ date: p.date, value: p.value }));
    if (rows.length === 0) rows.push({ date: today, value: 0 });
    const last = rows[rows.length - 1]!;
    last.continue = value;
    last.abandon = value;
    const horizon = Math.min(2 * goal, Math.max(goal - value, value + goal));
    for (let i = 1; i <= horizon; i++) {
      rows.push({
        date: addDays(today, i),
        continue: clampValue(value + i, goal),
        abandon: clampValue(value - i, goal),
      });
    }
    return rows;
  }, [state.points, value, goal, today]);

  const values = state.points.map((p) => p.value);
  const maxV = Math.max(0, ...values);
  const minV = Math.min(0, ...values);
  const zeroOffset = maxV - minV === 0 ? 0.5 : maxV / (maxV - minV);

  return (
    <div className="h-72 w-full sm:h-80">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 16, right: 12, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id={`fill-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset={0} stopColor="var(--progress)" stopOpacity={0.45} />
              <stop offset={zeroOffset} stopColor="var(--progress)" stopOpacity={0.04} />
              <stop offset={zeroOffset} stopColor="var(--regress)" stopOpacity={0.04} />
              <stop offset={1} stopColor="var(--regress)" stopOpacity={0.45} />
            </linearGradient>
            <linearGradient id={`stroke-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset={zeroOffset} stopColor="var(--progress)" />
              <stop offset={zeroOffset} stopColor="var(--regress)" />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="date"
            tickFormatter={formatShort}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            axisLine={{ stroke: "var(--border)" }}
            tickLine={false}
            minTickGap={32}
          />
          <YAxis
            domain={[-goal, goal]}
            ticks={[-goal, -Math.ceil(goal / 2), 0, Math.ceil(goal / 2), goal]}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11, fontFamily: "var(--font-mono)" }}
            axisLine={false}
            tickLine={false}
            width={44}
          />
          <ReferenceLine
            y={goal}
            stroke="var(--progress)"
            strokeOpacity={0.5}
            strokeDasharray="2 4"
            label={{
              value: chartLabel(identityLabel),
              position: "insideTopLeft",
              fill: "var(--progress)",
              fontSize: 11,
            }}
          />
          <ReferenceLine
            y={0}
            stroke="var(--midpoint)"
            strokeOpacity={0.8}
            label={{
              value: "Punto medio",
              position: "insideTopLeft",
              fill: "var(--midpoint)",
              fontSize: 11,
            }}
          />
          <ReferenceLine
            y={-goal}
            stroke="var(--regress)"
            strokeOpacity={0.5}
            strokeDasharray="2 4"
            label={{
              value: chartLabel(counterpartLabel),
              position: "insideBottomLeft",
              fill: "var(--regress)",
              fontSize: 11,
            }}
          />
          <ReferenceLine x={today} stroke="var(--foreground)" strokeOpacity={0.25} />
          <Tooltip
            cursor={{ stroke: "var(--border)" }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0]!.payload as Row;
              return (
                <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-card">
                  <div className="mb-1 font-semibold">{formatDay(String(label))}</div>
                  {row.value !== undefined && (
                    <div>
                      Balance: <span className="font-mono font-semibold">{signed(row.value)}</span>
                    </div>
                  )}
                  {row.value === undefined && row.continue !== undefined && (
                    <>
                      <div className="text-progress">
                        Si continúas: <span className="font-mono">{signed(row.continue)}</span>
                      </div>
                      <div className="text-regress">
                        Si abandonas: <span className="font-mono">{signed(row.abandon ?? 0)}</span>
                      </div>
                    </>
                  )}
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="value"
            baseValue={0}
            stroke={`url(#stroke-${gid})`}
            strokeWidth={2.5}
            fill={`url(#fill-${gid})`}
            connectNulls={false}
            isAnimationActive={false}
            dot={false}
            activeDot={{ r: 4, fill: "var(--foreground)" }}
          />
          <Line
            type="linear"
            dataKey="continue"
            stroke="var(--progress)"
            strokeWidth={2}
            strokeDasharray="5 5"
            isAnimationActive={false}
            dot={false}
            activeDot={false}
          />
          <Line
            type="linear"
            dataKey="abandon"
            stroke="var(--regress)"
            strokeWidth={2}
            strokeDasharray="5 5"
            isAnimationActive={false}
            dot={false}
            activeDot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
