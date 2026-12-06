import {
  Activity,
  Apple,
  BedDouble,
  BookOpen,
  Brain,
  Code2,
  Droplets,
  Dumbbell,
  Footprints,
  GlassWater,
  GraduationCap,
  Languages,
  MonitorOff,
  Moon,
  Music,
  PenLine,
  PiggyBank,
  Sparkles,
  Sprout,
  Wind,
  type LucideIcon,
} from "lucide-react";

export const HABIT_ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  music: { icon: Music, label: "Música" },
  dumbbell: { icon: Dumbbell, label: "Ejercicio y pesas" },
  book: { icon: BookOpen, label: "Lectura" },
  brain: { icon: Brain, label: "Mente" },
  meditation: { icon: Wind, label: "Meditación y respiración" },
  languages: { icon: Languages, label: "Idiomas" },
  code: { icon: Code2, label: "Código" },
  study: { icon: GraduationCap, label: "Estudio" },
  pen: { icon: PenLine, label: "Escribir" },
  footprints: { icon: Footprints, label: "Caminar" },
  run: { icon: Activity, label: "Correr y cardio" },
  droplets: { icon: Droplets, label: "Hidratación" },
  water: { icon: GlassWater, label: "Beber agua" },
  food: { icon: Apple, label: "Alimentación saludable" },
  moon: { icon: Moon, label: "Dormir" },
  bed: { icon: BedDouble, label: "Descanso" },
  "screen-off": { icon: MonitorOff, label: "Desconexión de pantallas" },
  savings: { icon: PiggyBank, label: "Ahorro" },
  sprout: { icon: Sprout, label: "Crecimiento" },
  sparkles: { icon: Sparkles, label: "Otro" },
};

export function HabitIcon({ name, className }: { name: string; className?: string }) {
  const Icon = HABIT_ICONS[name]?.icon ?? Sparkles;
  return <Icon className={className} aria-hidden="true" />;
}
