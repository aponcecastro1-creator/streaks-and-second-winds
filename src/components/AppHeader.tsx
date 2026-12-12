import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import { Award, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { InstallAppButton } from "./InstallAppButton";
import { Logo } from "./Logo";
import { HabitGuideButton } from "./HabitGuideButton";

const navItem =
  "inline-flex min-h-9 shrink-0 touch-manipulation items-center justify-center rounded-full px-3 text-xs font-semibold whitespace-nowrap transition-colors md:px-3.5 md:text-sm";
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
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
        <Logo />
        <nav className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-2" aria-label="Secciones">
          <div className="hidden items-center gap-1 rounded-full border border-border/70 bg-muted/50 p-1 sm:flex">
            <Link
              to="/habitos"
              className={navItem}
              activeProps={{ className: navItemActive }}
              inactiveProps={{ className: navItemInactive }}
            >
              Mis hábitos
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
              to="/calendario"
              className={navItem}
              activeProps={{ className: navItemActive }}
              inactiveProps={{ className: navItemInactive }}
            >
              Calendario
            </Link>
            <Link
              to="/misiones"
              className={navItem}
              activeProps={{ className: navItemActive }}
              inactiveProps={{ className: navItemInactive }}
            >
              Misiones
            </Link>
          </div>

          <Link
            to="/insignias"
            aria-label="Insignias"
            title="Insignias"
            className="inline-flex h-9 w-9 shrink-0 touch-manipulation items-center justify-center rounded-lg transition-colors hover:bg-accent"
            activeProps={{ className: "bg-progress/15 text-progress ring-1 ring-progress/40" }}
            inactiveProps={{ className: "text-muted-foreground hover:text-foreground" }}
          >
            <Award className="h-4 w-4" />
          </Link>

          <HabitGuideButton />
          <InstallAppButton />
          <span className="hidden max-w-44 truncate text-xs text-muted-foreground lg:inline">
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