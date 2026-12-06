/**
 * Badge engine ("Matrix" themed, Gears of War 3 style tiers).
 * Derived from habit states on every read, like the balance itself: nothing is stored.
 */
import { computeHabitState, type HabitState, type ISODate } from "./habit-engine";

export type Tier = "bronze" | "silver" | "gold" | "onyx";
export const TIERS: Tier[] = ["bronze", "silver", "gold", "onyx"];
export const TIER_LABEL: Record<Tier, string> = {
  bronze: "Bronce",
  silver: "Plata",
  gold: "Oro",
  onyx: "Ónice",
};
export const TIER_RANK: Record<Tier, string> = {
  bronze: "Acceso Inicial",
  silver: "Operador",
  gold: "Arquitecto",
  onyx: "El Elegido",
};

export interface BadgeHabitInput {
  startDate: ISODate;
  goalDays: number;
  checkDates: ISODate[];
}

interface Computed {
  habit: BadgeHabitInput;
  state: HabitState;
}

export interface ProgressiveBadge {
  kind: "progressive";
  id: string;
  name: string;
  lore: string;
  criterion: string;
  unit: string;
  thresholds: [number, number, number, number];
  value: number;
  /** Highest tier reached, or null. */
  tier: Tier | null;
  /** Next threshold to reach, or null when Ónice is reached. */
  next: number | null;
}

export interface EpicBadge {
  kind: "epic";
  id: string;
  name: string;
  lore: string;
  criterion: string;
  tier: Tier;
  /** Times earned (multiplier). 0 = locked. */
  count: number;
  /** Optional progress toward the first unlock. */
  progress?: { value: number; target: number };
}

export type Badge = ProgressiveBadge | EpicBadge;

export interface BadgeSummary {
  badges: Badge[];
  medals: Record<Tier, number>;
  unlocked: number;
  total: number;
}

function tierFor(value: number, t: readonly number[]): Tier | null {
  let tier: Tier | null = null;
  TIERS.forEach((name, i) => {
    if (value >= (t[i] ?? Infinity)) tier = name;
  });
  return tier;
}

function progressive(
  base: Omit<ProgressiveBadge, "kind" | "tier" | "next" | "value">,
  value: number,
): ProgressiveBadge {
  const tier = tierFor(value, base.thresholds);
  const next = base.thresholds.find((t) => value < t) ?? null;
  return { ...base, kind: "progressive", value, tier, next };
}

/** Habits whose balance ever reached +goal. */
function reachedGoal(c: Computed): boolean {
  return c.state.points.some((p) => p.value >= c.state.goal);
}

export function computeBadges(habits: BadgeHabitInput[], today: ISODate): BadgeSummary {
  const computed: Computed[] = habits.map((habit) => ({
    habit,
    state: computeHabitState({ ...habit, today }),
  }));

  const bestStreak = Math.max(0, ...computed.map((c) => c.state.bestStreak));
  const totalChecks = computed.reduce((s, c) => s + c.state.checkedDays, 0);
  const goalsReached = computed.filter(reachedGoal).length;
  const positiveNow = computed.filter((c) => c.state.value > 0).length;

  // Glitch: habits that dropped below 0 and later climbed back to 0 or more.
  const glitch = computed.filter((c) => {
    let wasNegative = false;
    for (const p of c.state.points) {
      if (p.value < 0) wasNegative = true;
      else if (wasNegative && p.status === "checked") return true;
    }
    return false;
  }).length;

  // Bullet time: reached +goal without a single missed day before it.
  const bullet = computed.filter((c) => {
    for (const p of c.state.points) {
      if (p.status === "missed") return false;
      if (p.value >= c.state.goal) return true;
    }
    return false;
  }).length;

  // Per-day maps for multi-habit badges.
  const byDay = new Map<ISODate, { active: number; checked: number; consolidated: number }>();
  for (const c of computed) {
    for (const p of c.state.points) {
      const d = byDay.get(p.date) ?? { active: 0, checked: 0, consolidated: 0 };
      d.active++;
      if (p.status === "checked") d.checked++;
      if (p.value / c.state.goal >= 0.5) d.consolidated++;
      byDay.set(p.date, d);
    }
  }
  let sync = 0;
  let architectDays = 0;
  for (const d of byDay.values()) {
    if (d.active >= 2 && d.checked === d.active) sync++;
    if (d.consolidated >= 3) architectDays++;
  }

  const badges: Badge[] = [
    progressive(
      {
        id: "spoon",
        name: "No hay cuchara",
        lore: "«No intentes doblar la cuchara. Comprende la verdad: no hay cuchara. Te doblas a ti mismo».",
        criterion: "Mejor racha de días seguidos en cualquier hábito",
        unit: "días",
        thresholds: [7, 21, 45, 66],
      },
      bestStreak,
    ),
    progressive(
      {
        id: "code",
        name: "Reescribiendo el Código",
        lore: "«El mundo responde a la repetición de tus patrones».",
        criterion: "Marcas acumuladas en todos tus hábitos",
        unit: "marcas",
        thresholds: [25, 100, 250, 500],
      },
      totalChecks,
    ),
    progressive(
      {
        id: "chosen",
        name: "Despertar del Elegido",
        lore: "«Empiezas a creer. Tu Mejor versión ya no es una simulación».",
        criterion: "Hábitos que alcanzaron su Mejor versión",
        unit: "hábitos",
        thresholds: [1, 3, 5, 10],
      },
      goalsReached,
    ),
    progressive(
      {
        id: "construct",
        name: "Maestro del Constructo",
        lore: "«Ejecutas varias rutinas a la vez sin que la Matrix se desestabilice».",
        criterion: "Hábitos con balance positivo al mismo tiempo",
        unit: "hábitos",
        thresholds: [2, 3, 5, 8],
      },
      positiveNow,
    ),
    progressive(
      {
        id: "download",
        name: "Descarga Neural",
        lore: "«Ya sé kung-fu». Incorporas nuevas identidades al sistema.",
        criterion: "Hábitos creados",
        unit: "hábitos",
        thresholds: [2, 4, 8, 12],
      },
      habits.length,
    ),
    {
      kind: "epic",
      id: "redpill",
      name: "La Píldora Roja",
      lore: "«Elegiste la verdad. No hay vuelta atrás».",
      criterion: "Marca tu primer hábito",
      tier: "bronze",
      count: totalChecks > 0 ? 1 : 0,
    },
    {
      kind: "epic",
      id: "glitch",
      name: "Glitch en la Matrix",
      lore: "«Viste al mismo gato dos veces»: alteraste un desenlace que parecía inevitable.",
      criterion: "Saca un hábito de la Peor versión (negativo) y regrésalo a 0 o más. Se acumula por hábito.",
      tier: "silver",
      count: glitch,
    },
    {
      kind: "epic",
      id: "sync",
      name: "Sincronización Total",
      lore: "«Cada proceso respondió a tu comando».",
      criterion: "Completa todos tus hábitos (mínimo 2) en un mismo día. Se acumula por día.",
      tier: "gold",
      count: sync,
    },
    {
      kind: "epic",
      id: "architect",
      name: "El Arquitecto",
      lore: "«Tu disciplina construyó un orden donde el azar no tiene cabida».",
      criterion: "Mantén 3 hábitos por encima del 50% de su Mejor versión durante 14 días",
      tier: "gold",
      count: architectDays >= 14 ? 1 : 0,
      progress: { value: Math.min(architectDays, 14), target: 14 },
    },
    {
      kind: "epic",
      id: "bullet",
      name: "Esquivando Balas",
      lore: "«Cuando estés listo, no tendrás que esquivarlas».",
      criterion: "Lleva un hábito a su Mejor versión sin fallar un solo día. Se acumula por hábito.",
      tier: "onyx",
      count: bullet,
    },
  ];

  const medals: Record<Tier, number> = { bronze: 0, silver: 0, gold: 0, onyx: 0 };
  let unlocked = 0;
  for (const b of badges) {
    if (b.kind === "progressive" && b.tier) {
      medals[b.tier]++;
      unlocked++;
    } else if (b.kind === "epic" && b.count > 0) {
      medals[b.tier] += b.count;
      unlocked++;
    }
  }
  return { badges, medals, unlocked, total: badges.length };
}

