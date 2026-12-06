import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Code2, Cpu, Eye, Pill, Sparkles, Spline, Users, Waypoints, Zap, Building2, Lock } from "lucide-react";
import { useMemo, useState, type ComponentType } from "react";
import { Progress } from "@/components/ui/progress";
import { computeBadges, TIER_LABEL, TIER_RANK, TIERS, type Badge, type Tier } from "@/lib/badges-engine";
import { habitsQueryOptions } from "@/lib/habits-api";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/insignias")({
  loader: ({ context }) => context.queryClient.ensureQueryData(habitsQueryOptions()),
  head: () => ({
    meta: [
      { title: "Insignias — Balance" },
      { name: "description", content: "Desbloquea insignias de Bronce a Ónice al doblar tu realidad con constancia." },
      { property: "og:title", content: "Insignias — Balance" },
      { property: "og:description", content: "Desbloquea insignias de Bronce a Ónice al doblar tu realidad con constancia." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BadgesPage,
});

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  spoon: Spline,
  code: Code2,
  chosen: Eye,
  construct: Users,
  download: Cpu,
  redpill: Pill,
  glitch: Waypoints,
  sync: Zap,
  architect: Building2,
  bullet: Sparkles,
};

const TIER_STYLE: Record<Tier, string> = {
  bronze: "from-amber-700 to-orange-900 text-amber-100 ring-amber-600/60",
  silver: "from-slate-300 to-slate-500 text-slate-900 ring-slate-300/70",
  gold: "from-yellow-300 to-amber-500 text-amber-950 ring-yellow-300/70",
  onyx: "from-zinc-800 to-black text-emerald-300 ring-emerald-400/80 shadow-[0_0_18px_rgba(52,211,153,0.45)]",
};

type Filter = "all" | "progress" | "unlocked" | "epic";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "progress", label: "En curso" },
  { key: "unlocked", label: "Desbloqueadas" },
  { key: "epic", label: "Momentos épicos" },
];

function badgeTier(b: Badge): Tier | null {
  return b.kind === "progressive" ? b.tier : b.count > 0 ? b.tier : null;
}

function BadgesPage() {
  const { data: habits } = useSuspenseQuery(habitsQueryOptions());
  const { today } = useToday();
  const [filter, setFilter] = useState<Filter>("all");

  const summary = useMemo(
    () =>
      computeBadges(
        habits.map((h) => ({
          startDate: h.start_date,
          goalDays: h.goal_days,
          checkDates: h.habit_checks.map((c) => c.check_date),
        })),
        today,
      ),
    [habits, today],
  );

  const shown = summary.badges.filter((b) => {
    if (filter === "epic") return b.kind === "epic";
    if (filter === "unlocked") return badgeTier(b) !== null;
    if (filter === "progress") return b.kind === "progressive" && b.next !== null;
    return true;
  });

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <section className="overflow-hidden rounded-2xl border border-emerald-500/30 bg-zinc-950 p-5 text-emerald-100 sm:p-7">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-emerald-400">// registro de servicio</p>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Insignias</h1>
        <p className="mt-1 text-sm text-emerald-200/70">
          {summary.unlocked} de {summary.total} insignias desbloqueadas. Cada marca reescribe tu realidad.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TIERS.map((t) => (
            <div key={t} className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-black/40 p-3">
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-full bg-linear-to-br font-bold ring-2", TIER_STYLE[t])}>
                {summary.medals[t]}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{TIER_LABEL[t]}</p>
                <p className="truncate font-mono text-[11px] text-emerald-300/60">{TIER_RANK[t]}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-6 flex gap-2 overflow-x-auto pb-1" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors",
              filter === f.key ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {shown.map((b) => (
          <BadgeCard key={b.id} badge={b} />
        ))}
        {shown.length === 0 && <p className="text-sm text-muted-foreground">Nada por aquí todavía. Sigue marcando.</p>}
      </div>
    </main>
  );
}

function BadgeCard({ badge }: { badge: Badge }) {
  const Icon = ICONS[badge.id] ?? Sparkles;
  const tier = badgeTier(badge);
  return (
    <article className={cn("rounded-2xl border bg-card p-4", !tier && "opacity-80")}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
        <div className="relative">
          <span
            className={cn(
              "grid size-14 place-items-center rounded-full ring-2",
              tier ? cn("bg-linear-to-br", TIER_STYLE[tier]) : "bg-muted text-muted-foreground ring-border",
            )}
          >
            {tier ? <Icon className="size-7" /> : <Lock className="size-6" />}
          </span>
          {badge.kind === "epic" && badge.count > 1 && (
            <span className="absolute -right-2 -bottom-1 rounded-full bg-emerald-500 px-1.5 font-mono text-xs font-bold text-black">
              ×{badge.count}
            </span>
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate font-semibold">{badge.name}</h2>
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
              {badge.kind === "epic" ? `Épica · ${TIER_LABEL[badge.tier]}` : tier ? TIER_LABEL[tier] : "Bloqueada"}
            </span>
          </div>
          <p className="mt-1 text-xs italic text-muted-foreground">{badge.lore}</p>
          <p className="mt-2 text-sm">{badge.criterion}</p>
          {badge.kind === "progressive" ? (
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                <span>
                  {badge.value} {badge.unit}
                </span>
                <span>{badge.next !== null ? `Siguiente: ${badge.next}` : "Rango máximo"}</span>
              </div>
              <Progress value={badge.next !== null ? (badge.value / badge.next) * 100 : 100} />
              <div className="mt-2 flex gap-1">
                {TIERS.map((t, i) => (
                  <span
                    key={t}
                    title={`${TIER_LABEL[t]}: ${badge.thresholds[i]} ${badge.unit}`}
                    className={cn(
                      "flex-1 rounded py-0.5 text-center font-mono text-[10px]",
                      badge.value >= (badge.thresholds[i] ?? Infinity) ? cn("bg-linear-to-br", TIER_STYLE[t]) : "bg-muted text-muted-foreground",
                    )}
                  >
                    {badge.thresholds[i]}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            badge.progress && badge.count === 0 && (
              <div className="mt-3">
                <Progress value={(badge.progress.value / badge.progress.target) * 100} />
                <p className="mt-1 text-xs text-muted-foreground">
                  {badge.progress.value} / {badge.progress.target} días
                </p>
              </div>
            )
          )}
        </div>
      </div>
    </article>
  );
}
