import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { InstallAppButton } from "./InstallAppButton";
import { Logo } from "./Logo";
import { HabitGuideButton } from "./HabitGuideButton";

const navItem =
  "inline-flex min-h-9 shrink-0 touch-manipulation items-center justify-center rounded-full px-2 text-[11px] font-semibold whitespace-nowrap transition-colors sm:px-3.5 sm:text-sm";
const navItemActive = "bg-background text-foreground shadow-sm ring-1 ring-border";
const navItemInactive = "text-muted-foreground hover:text-foreground";

export function AppHeader() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };

  return (
    <header className="sticky top-0 z-30 shrink-0 border-b bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-1.5 px-2.5 sm:gap-2 sm:px-6">
        <Logo compactOnMobile />
        <nav className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-3" aria-label="Secciones">
          <div className="flex items-center gap-0.5 rounded-full border border-border/70 bg-muted/50 p-1 sm:gap-1">
            <Link
              to="/habitos"
              className={navItem}
              activeProps={{ className: navItemActive }}
              inactiveProps={{ className: navItemInactive }}
            >
              <span className="sm:hidden">Hábitos</span>
              <span className="hidden sm:inline">Mis hábitos</span>
            </Link>
            <Link
              to="/tiempo"
              className={navItem}
              activeProps={{ className: navItemActive }}
              inactiveProps={{ className: navItemInactive }}
            >
              Tiempo
            </Link>
            <Link
              to="/insignias"
              className={navItem}
              activeProps={{ className: navItemActive }}
              inactiveProps={{ className: navItemInactive }}
            >
              <span className="sm:hidden">Insignias</span>
              <span className="hidden sm:inline">Mis Insignias</span>
            </Link>
          </div>
          <HabitGuideButton />
          <InstallAppButton />
          <span className="hidden max-w-48 truncate text-xs text-muted-foreground md:inline">
            {user.email}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={signOut}
            aria-label="Cerrar sesión"
            className="shrink-0 px-2 sm:px-3"
          >
            <LogOut />
            <span className="hidden sm:inline">Salir</span>
          </Button>
        </nav>
      </div>
    </header>
  );
}