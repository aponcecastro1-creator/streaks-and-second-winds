import { TIERS, type Badge, type Tier } from "./badges-engine";
import { progressiveLore } from "./badge-lore";

/** Viewing a rank never awards it or changes the underlying achievement. */
export function inspectBadge(badge: Badge, requested?: Tier) {
  const tier = badge.kind === "epic" ? badge.tier : (requested ?? badge.tier ?? "bronze");
  const target =
    badge.kind === "progressive"
      ? (badge.thresholds[TIERS.indexOf(tier)] ?? Infinity)
      : (badge.progress?.target ?? 1);
  const earnedValue =
    badge.kind === "progressive"
      ? badge.value
      : badge.count > 0
        ? target
        : (badge.progress?.value ?? 0);
  const unlocked = badge.kind === "progressive" ? earnedValue >= target : badge.count > 0;
  const value =
    badge.kind === "progressive"
      ? unlocked
        ? earnedValue
        : (badge.dailyValue ?? earnedValue)
      : unlocked
        ? target
        : (badge.progress?.value ?? 0);
  const lore = unlocked
    ? badge.kind === "progressive"
      ? progressiveLore(badge, tier)
      : badge.lore
    : null;
  return { tier, target, value, unlocked, lore, remaining: Math.max(0, target - value) };
}
