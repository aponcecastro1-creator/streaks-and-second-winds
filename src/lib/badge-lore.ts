import type { ProgressiveBadge, Tier } from "./badges-engine";

/** Presentation-only narratives: achievement rules stay in the badge engine. */
const LORE_BY_RANK: Record<string, Record<Tier, string>> = {
  spoon: {
    bronze: "«Empiezas a notar la distorsión. Las reglas del entorno no son tan rígidas como creías».",
    silver: "«No intentes doblar la cuchara. Comprende la verdad: no hay cuchara».",
    gold: "«No doblas la cuchara; te doblas a ti mismo. La realidad cede ante tu voluntad».",
    onyx: "«Ya no existe cuchara ni límite. El código responde enteramente a tu presencia».",
  },
  code: {
    bronze: "«Tus primeras pulsaciones alteran el flujo de datos del sistema».",
    silver: "«El mundo responde a la repetición constante de tus patrones».",
    gold: "«Compilando una nueva arquitectura mental línea por línea».",
    onyx: "«Has reescrito el núcleo del sistema; tu disciplina es la nueva ley».",
  },
  chosen: {
    bronze: "«Empiezas a creer. Tu Mejor versión ya no es una simulación».",
    silver: "«La ilusión se fractura en múltiples frentes a la vez».",
    gold: "«Mueves el mundo con la certeza de quien ve el código fuente».",
    onyx: "«Trascendiste la simulación. Eres el arquitecto de tu propia realidad».",
  },
  construct: {
    bronze: "«Mantienes en balance dos hilos de ejecución paralelos».",
    silver: "«Ejecutas varias rutinas a la vez sin que el sistema sufra sobrecarga».",
    gold: "«Control de ancho de banda total: dominas múltiples realidades».",
    onyx: "«Constructo perfecto. Nada en tu entorno escapa a tu sincronía».",
  },
  download: {
    bronze: "«Sé lo básico». Iniciando protocolo de carga cognitiva.",
    silver: "«Ya sé kung-fu». Incorporas nuevas identidades al sistema.",
    gold: "«Sobrescribiendo limitaciones biológicas a velocidad cuántica».",
    onyx: "«Biblioteca neuronal ilimitada. Aprendes lo que decides ser».",
  },
};

export function progressiveLore(badge: ProgressiveBadge, tier: Tier): string {
  return LORE_BY_RANK[badge.id]?.[tier] ?? badge.lore;
}