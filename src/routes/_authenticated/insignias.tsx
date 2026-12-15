import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Award, Check, LockKeyhole } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { BadgeMedallion } from "@/components/badges/BadgeMedallion";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { inspectBadge } from "@/lib/badge-inspector";
import { useBadgeNotifications } from "@/lib/badge-notifications";
import { computeBadges, TIER_LABEL, TIERS, type Badge, type Tier } from "@/lib/badges-engine";
import { focusSessionsQueryOptions } from "@/lib/focus-api";
import { habitsQueryOptions } from "@/lib/habits-api";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/insignias")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(habitsQueryOptions()),
      context.queryClient.ensureQueryData(focusSessionsQueryOptions()),
    ]),
  head: () => ({
    meta: [
      { title: "Insignias — Balance" },
      {
        name: "description",
        content: "Desbloquea insignias de Bronce a Ónice al doblar tu realidad con constancia.",
      },
      { property: "og:title", content: "Insignias — Balance" },
      {
        property: "og:description",
        content: "Desbloquea insignias de Bronce a Ónice al doblar tu realidad con constancia.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BadgesView,
});

const TIER_STYLE: Record<Tier, string> = {
  bronze: "medal-bronze medal-chip",
  silver: "medal-silver medal-chip",
  gold: "medal-gold medal-chip",
  onyx: "medal-onyx medal-chip text-white hover:text-white",
};

type Filter = "all" | "habits" | "focus";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "habits", label: "Hábitos" },
  { key: "focus", label: "Tiempo" },
];

export function BadgesView() {
  const { data: habits } = useSuspenseQuery(habitsQueryOptions());
  const { data: sessions } = useSuspenseQuery(focusSessionsQueryOptions());
  const { today } = useToday();
  const [filter, setFilter] = useState<Filter>("all");
  const { focusBadgeId, focusTrigger, clearFocusBadge } = useBadgeNotifications();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const summary = useMemo(
    () =>
      computeBadges(
        habits.map((h) => ({
          id: h.id,
          startDate: h.start_date,
          goalDays: h.goal_days,
          checkDates: h.habit_checks.map((c) => c.check_date),
        })),
        today,
        sessions.map((s) => ({
          id: s.id,
          habitId: s.habit_id,
          durationSeconds: s.duration_seconds,
          completedAt: s.completed_at,
          mode: s.mode,
        })),
      ),
    [habits, sessions, today],
  );

  useEffect(() => {
    if (!focusBadgeId || focusTrigger === 0) return;

    const target = summary.badges.find((b) => b.id === focusBadgeId);
    if (target && filter !== "all" && target.category !== filter) {
      setFilter("all");
    }

    setHighlightedId(focusBadgeId);
    const scrollTimer = window.setTimeout(() => {
      document.getElementById(`badge-${focusBadgeId}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      clearFocusBadge();
    }, 320);

    const glowTimer = window.setTimeout(() => {
      setHighlightedId((prev) => (prev === focusBadgeId ? null : prev));
    }, 2800);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(glowTimer);
    };
  }, [focusBadgeId, focusTrigger, summary.badges, filter, clearFocusBadge]);

  const shown = summary.badges.filter((b) => {
    if (filter === "habits") return b.category === "habits";
    if (filter === "focus") return b.category === "focus";
    return true;
  });

  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 pt-5 sm:px-6 sm:pt-7">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight sm:text-2xl">
          <Award className="h-5 w-5 shrink-0 text-progress sm:h-6 sm:w-6" />
          <span className="truncate">Insignias</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          {summary.unlocked} de {summary.total} insignias desbloqueadas. Cada marca y cada minuto
          reescriben tu realidad.
        </p>
      </div>

      <div className="mt-5 flex gap-2 overflow-x-auto pb-1" role="tablist">
        {FILTERS.map((f) => (
          <Button
            key={f.key}
            variant={filter === f.key ? "default" : "ghost"}
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors",
              filter === f.key
                ? "border-primary bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label}
          </Button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {shown.map((b) => (
          <BadgeCard key={b.id} badge={b} highlighted={highlightedId === b.id} />
        ))}
      </div>
    </main>
  );
}

function BadgeCard({ badge, highlighted }: { badge: Badge; highlighted: boolean }) {
  const [selected, setSelected] = useState<Tier>();
  const [gleam, setGleam] = useState(0);
  const view = inspectBadge(badge, selected);
  const { tier, unlocked, remaining, target, lore } = view;
  const isOnyxUnlocked = unlocked && tier === "onyx";

  return (
    <article
      id={`badge-${badge.id}`}
      className={cn(
        "badge-card rounded-lg border bg-card p-4 transition-[border-color,box-shadow] duration-300",
        isOnyxUnlocked &&
          "border-emerald-400/55 shadow-[inset_0_0_24px_-12px_rgba(52,211,153,0.42)]",
        highlighted && "border-yellow-400/80 ring-2 ring-yellow-400/60",
      )}
      aria-label={badge.name}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            if (unlocked) setGleam((g) => g + 1);
          }}
          aria-label={`Ver brillo de ${badge.name}`}
          className="badge-art relative cursor-pointer touch-manipulation rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
        >
          <BadgeMedallion
            key={`${tier}-${unlocked}-${gleam}`}
            symbol={badge.id}
            tier={tier}
            locked={!unlocked}
            label={`${badge.name} — ${TIER_LABEL[tier]} — ${unlocked ? "Desbloqueada" : "Bloqueada"}`}
          />
          {badge.kind === "epic" && badge.count > 1 && (
            <span className="absolute right-0 bottom-0 rounded border border-primary/40 bg-primary px-1.5 font-mono text-xs font-bold text-primary-foreground">
              ×{badge.count}
            </span>
          )}
        </button>

        <div className="min-w-0">
          <h2 className="truncate font-semibold" title={badge.name}>
            {badge.name}
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            {unlocked ? (
              <Check className="size-3 shrink-0" />
            ) : (
              <LockKeyhole className="size-3 shrink-0" />
            )}
            {badge.kind === "epic" ? "Épica · " : ""}
            {TIER_LABEL[tier]} · {unlocked ? "Desbloqueada" : "Bloqueada"}
          </p>
          <p
            className={cn(
              "mt-2 min-h-8 text-xs text-muted-foreground",
              unlocked ? "italic" : "font-mono",
            )}
            aria-live="polite"
          >
            {lore ?? "// REGISTRO CIFRADO"}
          </p>
          <p className="mt-2 text-sm">{badge.criterion}</p>
        </div>
      </div>

      {badge.kind === "progressive" ? (
        <div className="mt-4 border-t border-border pt-3">
          <div
            className="mb-2 flex flex-wrap justify-between gap-1 text-xs text-muted-foreground"
            aria-live="polite"
          >
            <span>
              {view.value} {badge.unit}
            </span>
            <span>
              {unlocked ? `${TIER_LABEL[tier]} conseguido` : `Faltan ${remaining} ${badge.unit}`}
            </span>
          </div>
          <Progress value={Math.min(100, (view.value / target) * 100)} />
          <div
            className="mt-3 grid grid-cols-4 gap-2"
            role="group"
            aria-label={`Rangos de ${badge.name}`}
          >
            {TIERS.map((t, i) => {
              const earned = inspectBadge(badge, t).unlocked;
              return (
                <Button
                  key={t}
                  variant="ghost"
                  aria-pressed={tier === t}
                  aria-label={`${TIER_LABEL[t]} de ${badge.name}: ${earned ? "desbloqueada" : "bloqueada"}`}
                  onClick={() => {
                    setSelected(t);
                    if (earned) setGleam((g) => g + 1);
                  }}
                  title={`${TIER_LABEL[t]}: ${badge.thresholds[i]} ${badge.unit}`}
                  className={cn(
                    "badge-rank h-auto min-h-12 min-w-0 flex-col gap-1 rounded border px-1 py-2 text-xs transition-transform active:scale-[0.97]",
                    earned ? TIER_STYLE[t] : "border-border bg-muted text-muted-foreground",
                  )}
                >
                  <span className="flex items-center gap-1">
                    {earned ? <Check className="size-3" /> : <LockKeyhole className="size-3" />}
                    <span>{TIER_LABEL[t]}</span>
                  </span>
                  <span className="font-mono text-[10px]">{badge.thresholds[i]}</span>
                </Button>
              );
            })}
          </div>
        </div>
      ) : badge.progress && !unlocked ? (
        <div className="mt-3">
          <Progress value={(badge.progress.value / badge.progress.target) * 100} />
          <p className="mt-1 text-xs text-muted-foreground">
            {badge.progress.value} / {badge.progress.target} {badge.progress.unit ?? "días"}
          </p>
        </div>
      ) : null}
    </article>
  );
}
