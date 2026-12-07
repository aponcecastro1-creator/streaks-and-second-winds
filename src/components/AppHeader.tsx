import { toast } from "sonner";
import { localDb, clearLocalData } from "@/lib/local-db";
import { syncPending } from "@/lib/sync";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useRouteContext } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { InstallAppButton } from "./InstallAppButton";
import { Logo } from "./Logo";
import { menuTransition } from "@/lib/menu-transition";
import { HabitGuideButton } from "./HabitGuideButton";

const navItem =
  "inline-flex min-h-9 shrink-0 touch-manipulation items-center justify-center rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors sm:px-4 sm:text-sm";

const navItemActive = "bg-background text-foreground shadow-sm ring-1 ring-border";
const navItemInactive = "text-muted-foreground hover:text-foreground";

export function AppHeader() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();

    const signOut = async () => {
    await syncPending();
    if ((await localDb.outbox.count()) > 0) {
      toast.error("Tienes cambios sin subir. Conéctate a internet para cerrar sesión.");
      return;
    }
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await clearLocalData();
    navigate({ to: "/auth", replace: true });
  };

  return (
    <header className="sticky top-0 z-30 border-b bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
        <Logo compactOnMobile />
        <nav className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-3" aria-label="Secciones">
          <div className="flex items-center gap-1 rounded-full border border-border/70 bg-muted/50 p-1">
            <Link
              to="/habitos"
              viewTransition={menuTransition(pathname, "/habitos")}
              className={navItem}
              activeProps={{ className: navItemActive }}
              inactiveProps={{ className: navItemInactive }}
            >
              Mis hábitos
            </Link>
            <Link
              to="/insignias"
              viewTransition={menuTransition(pathname, "/insignias")}
              className={navItem}
              activeProps={{ className: navItemActive }}
              inactiveProps={{ className: navItemInactive }}
            >
              Mis Insignias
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
