import { Link } from "@tanstack/react-router";
import { CalendarDays, Scale, Target, Timer } from "lucide-react";

const ITEMS = [
  { to: "/habitos", label: "Hábitos", icon: Scale },
  { to: "/tiempo", label: "Tiempo", icon: Timer },
  { to: "/calendario", label: "Calendario", icon: CalendarDays },
  { to: "/misiones", label: "Misiones", icon: Target },
] as const;

export function MobileBottomNav() {
  return (
    <nav
      aria-label="Navegación móvil"
      className="z-30 shrink-0 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
    >
      <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex touch-manipulation flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors"
              activeProps={{
                className: "bg-progress/12 text-progress font-semibold",
              }}
              inactiveProps={{
                className: "text-muted-foreground hover:text-foreground",
              }}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}