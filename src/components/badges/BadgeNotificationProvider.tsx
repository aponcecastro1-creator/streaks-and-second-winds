import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { ArrowRight, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BadgeMedallion } from "./BadgeMedallion";
import {
  BadgeNotificationContext,
  buildBadgeCounts,
  buildBadgeSnapshot,
  diffBadgeSnapshots,
  readBadgeCounts,
  readBadgeSnapshot,
  readUnseenBadges,
  writeBadgeCounts,
  writeBadgeSnapshot,
  writeUnseenBadges,
  type BadgeCounts,
  type BadgeSnapshot,
  type BadgeUnlockNotice,
} from "@/lib/badge-notifications";
import { computeBadges, TIER_LABEL, type Tier } from "@/lib/badges-engine";
import { focusSessionsQueryOptions } from "@/lib/focus-api";
import { habitsQueryOptions } from "@/lib/habits-api";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

const TIER_CARD_ACCENT: Record<Tier, string> = {
  bronze: "border-amber-500/60 shadow-[0_12px_28px_-10px_rgba(245,158,11,0.45)]",
  silver: "border-slate-300/60 shadow-[0_12px_28px_-10px_rgba(203,213,225,0.4)]",
  gold: "border-yellow-400/75 shadow-[0_12px_28px_-10px_rgba(250,204,21,0.5)]",
  onyx: "border-emerald-400/75 shadow-[0_12px_28px_-10px_rgba(52,211,153,0.55)]",
};

export function BadgeNotificationProvider({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { today } = useToday();
  const habitsQuery = useQuery(habitsQueryOptions());
  const focusQuery = useQuery(focusSessionsQueryOptions());

  const isBadgesPage = pathname.replace(/\/$/, "") === "/insignias";
  const [hasUnseen, setHasUnseen] = useState<boolean>(() => readUnseenBadges(userId));
  const [queue, setQueue] = useState<BadgeUnlockNotice[]>([]);
  const [focusBadgeId, setFocusBadgeId] = useState<string | null>(null);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const prevSnapshotRef = useRef<BadgeSnapshot | null>(null);
  const prevCountsRef = useRef<BadgeCounts | null>(null);
  const trackedUserRef = useRef<string>(userId);

  if (trackedUserRef.current !== userId) {
    trackedUserRef.current = userId;
    prevSnapshotRef.current = null;
    prevCountsRef.current = null;
  }

  useEffect(() => {
    if (isBadgesPage && hasUnseen) {
      setHasUnseen(false);
      writeUnseenBadges(userId, false);
    }
  }, [isBadgesPage, hasUnseen, userId]);

  useEffect(() => {
    if (!habitsQuery.isSuccess || !focusQuery.isSuccess) return;

    const summary = computeBadges(
      habitsQuery.data.map((h) => ({
        id: h.id,
        startDate: h.start_date,
        goalDays: h.goal_days,
        checkDates: h.habit_checks.map((c) => c.check_date),
      })),
      today,
      focusQuery.data.map((s) => ({
        habitId: s.habit_id,
        durationSeconds: s.duration_seconds,
        completedAt: s.completed_at,
      })),
    );

    if (!prevSnapshotRef.current) {
      const stored = readBadgeSnapshot(userId);
      if (!stored) {
        const initial = buildBadgeSnapshot(summary.badges);
        const initialCounts = buildBadgeCounts(summary.badges);
        prevSnapshotRef.current = initial;
        prevCountsRef.current = initialCounts;
        writeBadgeSnapshot(userId, initial);
        writeBadgeCounts(userId, initialCounts);
        return;
      }
      prevSnapshotRef.current = stored;
    }

    if (!prevCountsRef.current) {
      const storedCounts = readBadgeCounts(userId);
      if (!storedCounts) {
        const initialCounts = buildBadgeCounts(summary.badges);
        prevCountsRef.current = initialCounts;
        writeBadgeCounts(userId, initialCounts);
      } else {
        prevCountsRef.current = storedCounts;
      }
    }

    const { notices, nextSnapshot, nextCounts, changed, countsChanged } = diffBadgeSnapshots(
      prevSnapshotRef.current,
      summary.badges,
      prevCountsRef.current,
    );
    if (changed) {
      prevSnapshotRef.current = nextSnapshot;
      writeBadgeSnapshot(userId, nextSnapshot);
    }
    if (countsChanged) {
      prevCountsRef.current = nextCounts;
      writeBadgeCounts(userId, nextCounts);
    }
    if (notices.length === 0) return;

    setQueue((prev) => [...prev, ...notices]);

    if (!isBadgesPage) {
      setHasUnseen(true);
      writeUnseenBadges(userId, true);
    }
  }, [
    habitsQuery.isSuccess,
    habitsQuery.data,
    focusQuery.isSuccess,
    focusQuery.data,
    today,
    userId,
    isBadgesPage,
  ]);

  const current = queue[0] ?? null;

  const dismissCurrent = useCallback(() => {
    setQueue((prev) => prev.slice(1));
  }, []);

  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => {
      dismissCurrent();
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [current, dismissCurrent]);

  const openNotice = useCallback(
    (notice: BadgeUnlockNotice) => {
      setFocusBadgeId(notice.id);
      setFocusTrigger((n) => n + 1);
      setQueue((prev) => prev.slice(1));
      setHasUnseen(false);
      writeUnseenBadges(userId, false);
      void navigate({ to: "/insignias" });
    },
    [navigate, userId],
  );

  const clearFocusBadge = useCallback(() => {
    setFocusBadgeId(null);
  }, []);

  const value = useMemo(
    () => ({ hasUnseen, focusBadgeId, focusTrigger, clearFocusBadge }),
    [hasUnseen, focusBadgeId, focusTrigger, clearFocusBadge],
  );

  return (
    <BadgeNotificationContext.Provider value={value}>
      {children}
      {current && (
        <div
          key={`${current.id}-${current.tier}-${current.event}-${current.count ?? 1}`}
          role="status"
          aria-live="polite"
          className={cn(
            "badge-peek-enter fixed right-0 top-[calc(env(safe-area-inset-top)+4.75rem)] z-50 flex max-w-[min(19.5rem,calc(100vw-1rem))] items-center gap-1.5 rounded-l-2xl border border-r-0 bg-card/95 py-2 pl-2.5 pr-2 backdrop-blur-md",
            TIER_CARD_ACCENT[current.tier],
          )}
        >
          <button
            type="button"
            onClick={() => openNotice(current)}
            className="flex min-w-0 flex-1 cursor-pointer touch-manipulation items-center gap-2.5 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-ring"
          >
            <div className="pointer-events-none w-11 shrink-0">
              <BadgeMedallion
                symbol={current.id}
                tier={current.tier}
                locked={false}
                label={current.name}
              />
            </div>
            <div className="min-w-0 flex-1 pr-1">
              <p className="truncate text-[10px] font-bold uppercase tracking-wider text-yellow-400">
                {current.event === "unlocked"
                  ? "¡Insignia desbloqueada!"
                  : current.event === "stacked"
                    ? `¡Insignia acumulada (×${current.count})!`
                    : `¡Evolución a ${TIER_LABEL[current.tier]}!`}
              </p>
              <p className="truncate text-sm font-bold text-foreground">{current.name}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                <span>Toca para ver</span>
                <ArrowRight className="h-3 w-3 shrink-0" />
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={dismissCurrent}
            aria-label="Cerrar aviso de insignia"
            className="shrink-0 cursor-pointer touch-manipulation rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </BadgeNotificationContext.Provider>
  );
}