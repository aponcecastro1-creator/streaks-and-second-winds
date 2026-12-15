import { createContext, useContext } from "react";
import { TIERS, type Badge, type Tier } from "./badges-engine";

export type BadgeSnapshot = Record<string, number>;

export interface BadgeUnlockNotice {
  id: string;
  name: string;
  tier: Tier;
  kind: Badge["kind"];
  event: "unlocked" | "evolved";
}

export interface BadgeNotificationContextValue {
  hasUnseen: boolean;
  focusBadgeId: string | null;
  focusTrigger: number;
  clearFocusBadge: () => void;
}

export const BadgeNotificationContext = createContext<BadgeNotificationContextValue>({
  hasUnseen: false,
  focusBadgeId: null,
  focusTrigger: 0,
  clearFocusBadge: () => {},
});

export function useBadgeNotifications() {
  return useContext(BadgeNotificationContext);
}

export function badgeRankIndex(badge: Badge): number {
  if (badge.kind === "progressive") {
    return badge.tier ? TIERS.indexOf(badge.tier) : -1;
  }
  return badge.count > 0 ? TIERS.indexOf(badge.tier) : -1;
}

export function buildBadgeSnapshot(badges: Badge[]): BadgeSnapshot {
  const snapshot: BadgeSnapshot = {};
  for (const badge of badges) {
    snapshot[badge.id] = badgeRankIndex(badge);
  }
  return snapshot;
}

export function diffBadgeSnapshots(
  prev: BadgeSnapshot,
  badges: Badge[],
): { notices: BadgeUnlockNotice[]; nextSnapshot: BadgeSnapshot; changed: boolean } {
  const nextSnapshot: BadgeSnapshot = {};
  const notices: BadgeUnlockNotice[] = [];
  let changed = Object.keys(prev).length !== badges.length;

  for (const badge of badges) {
    const prevRank = prev[badge.id] ?? -1;
    const currRank = badgeRankIndex(badge);
    nextSnapshot[badge.id] = currRank;

    if (prev[badge.id] !== currRank) {
      changed = true;
    }

    if (currRank > prevRank) {
      const tier = TIERS[currRank] ?? "bronze";
      notices.push({
        id: badge.id,
        name: badge.name,
        tier,
        kind: badge.kind,
        event: prevRank === -1 ? "unlocked" : "evolved",
      });
    }
  }

  notices.sort((a, b) => TIERS.indexOf(b.tier) - TIERS.indexOf(a.tier));
  return { notices, nextSnapshot, changed };
}

function snapshotKey(userId: string) {
  return `balance:badge-snapshot:${userId}`;
}

function unseenKey(userId: string) {
  return `balance:badge-unseen:${userId}`;
}

export function readBadgeSnapshot(userId: string): BadgeSnapshot | null {
  try {
    const raw = window.localStorage.getItem(snapshotKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as BadgeSnapshot;
  } catch {
    return null;
  }
}

export function writeBadgeSnapshot(userId: string, snapshot: BadgeSnapshot): void {
  try {
    window.localStorage.setItem(snapshotKey(userId), JSON.stringify(snapshot));
  } catch {
    // Storage optional
  }
}

export function readUnseenBadges(userId: string): boolean {
  try {
    return window.localStorage.getItem(unseenKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function writeUnseenBadges(userId: string, unseen: boolean): void {
  try {
    if (unseen) {
      window.localStorage.setItem(unseenKey(userId), "1");
    } else {
      window.localStorage.removeItem(unseenKey(userId));
    }
  } catch {
    // Storage optional
  }
}
