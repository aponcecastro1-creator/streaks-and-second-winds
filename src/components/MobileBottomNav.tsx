import { Link } from "@tanstack/react-router";
import { Award, Scale, Timer } from "lucide-react";
import { useBadgeNotifications } from "@/lib/badge-notifications";

const ITEMS = [
  { to: "/habitos", label: "Hábitos", icon: Scale },
  { to: "/tiempo", label: "Tiempo", icon: Timer },
  { to: "/insignias", label: "Insignias", icon: Award },
] as const;

export function MobileBottomNav() {
  const { hasUnseen } = useBadgeNotifications();

  return (
    <nav
      aria-label="Navegación móvil"
      className="z-30 shrink-0 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
    >
      <div className="grid grid-cols-3 gap-1 px-2 py-1.5">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isBadgeAlert = item.to === "/insignias" && hasUnseen;

          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex touch-manipulation flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors"
              activeProps={{
                className: "bg-progress/12 text-progress font-semibold",
              }}
              inactiveProps={{
                className: isBadgeAlert
                  ? "text-yellow-400 font-semibold drop-shadow-[0_0_8px_rgba(250,204,21,0.65)] hover:text-yellow-300"
                  : "text-muted-foreground hover:text-foreground",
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
