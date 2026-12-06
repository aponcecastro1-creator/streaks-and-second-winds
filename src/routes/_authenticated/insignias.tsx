import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { BadgeMedallion } from "@/components/badges/BadgeMedallion";
import { Button } from "@/components/ui/button";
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

const TIER_STYLE: Record<Tier, string> = {
  bronze: "medal-bronze medal-chip",
  silver: "medal-silver medal-chip",
  gold: "medal-gold medal-chip",
  onyx: "medal-onyx medal-chip",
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
      <section className="overflow-hidden border-b border-primary/25 pb-6 text-foreground">
        <p className="font-mono text-xs uppercase text-primary">// registro de servicio</p>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Insignias</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {summary.unlocked} de {summary.total} insignias desbloqueadas. Cada marca reescribe tu realidad.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TIERS.map((t) => (
            <div key={t} className="flex items-center gap-3 border-l border-border pl-3">
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-md font-bold", TIER_STYLE[t])}>
                {summary.medals[t]}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{TIER_LABEL[t]}</p>
                <p className="truncate font-mono text-[11px] text-muted-foreground">{TIER_RANK[t]}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-6 flex gap-2 overflow-x-auto pb-1" role="tablist">
        {FILTERS.map((f) => (
          <Button
            key={f.key}
            variant={filter === f.key ? "default" : "ghost"}
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors",
              filter === f.key ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label}
          </Button>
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
  const tier = badgeTier(badge);
  return (
    <article className="badge-card rounded-lg border bg-card p-4">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 sm:gap-4">
        <div className="badge-art relative">
          <BadgeMedallion symbol={badge.id} tier={tier} label={`${badge.name} — ${tier ? TIER_LABEL[tier] : "Bloqueada"}`} />
          {badge.kind === "epic" && badge.count > 1 && (
            <span className="absolute right-0 bottom-0 rounded border border-primary/40 bg-primary px-1.5 font-mono text-xs font-bold text-primary-foreground">
              ×{badge.count}
            </span>
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 max-w-full truncate font-semibold" title={badge.name}>{badge.name}</h2>
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
              {badge.kind === "epic" ? `Épica · ${TIER_LABEL[badge.tier]}` : tier ? TIER_LABEL[tier] : "Bloqueada"}
            </span>
          </div>
          <p className="mt-1 text-xs italic text-muted-foreground">{badge.lore}</p>
          <p className="mt-2 text-sm">{badge.criterion}</p>
          {badge.kind === "progressive" ? (
            <div className="mt-3">
              <div className="mb-1 flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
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
                      badge.value >= (badge.thresholds[i] ?? Infinity) ? TIER_STYLE[t] : "bg-muted text-muted-foreground",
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
