import {
  BookOpen,
  Brain,
  Code2,
  Droplets,
  Dumbbell,
  Footprints,
  Languages,
  Moon,
  Music,
  PenLine,
  Sparkles,
  Sprout,
  type LucideIcon,
} from "lucide-react";

export const HABIT_ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  music: { icon: Music, label: "Música" },
  dumbbell: { icon: Dumbbell, label: "Ejercicio" },
  book: { icon: BookOpen, label: "Lectura" },
  brain: { icon: Brain, label: "Mente" },
  languages: { icon: Languages, label: "Idiomas" },
  code: { icon: Code2, label: "Programar" },
  pen: { icon: PenLine, label: "Escribir" },
  footprints: { icon: Footprints, label: "Caminar" },
  droplets: { icon: Droplets, label: "Hidratación" },
  moon: { icon: Moon, label: "Dormir" },
  sprout: { icon: Sprout, label: "Crecimiento" },
  sparkles: { icon: Sparkles, label: "Otro" },
};

export function HabitIcon({ name, className }: { name: string; className?: string }) {
  const Icon = HABIT_ICONS[name]?.icon ?? Sparkles;
  return <Icon className={className} aria-hidden="true" />;
}
