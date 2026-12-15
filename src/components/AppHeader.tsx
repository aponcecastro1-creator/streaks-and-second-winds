import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useBadgeNotifications } from "@/lib/badge-notifications";
import { applyNeonTheme, clearActiveNeonTheme } from "@/lib/neon-theme";
import { clearCachedAuthUser } from "@/lib/offline-sync";
import { InstallAppButton } from "./InstallAppButton";
import { Logo } from "./Logo";
import { ThemeSettingsDialog } from "./ThemeSettingsDialog";

const navItem =
  "inline-flex min-h-9 shrink-0 touch-manipulation items-center justify-center rounded-full px-3 text-xs font-semibold whitespace-nowrap transition-colors md:px-3.5 md:text-sm";
const navItemActive = "bg-background text-foreground shadow-sm ring-1 ring-border";
const navItemInactive = "text-muted-foreground hover:text-foreground";
const navItemBadgeAlert =
  "text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.6)] hover:text-yellow-300";

export function AppHeader() {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { hasUnseen } = useBadgeNotifications();

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    clearCachedAuthUser();
    clearActiveNeonTheme();
    applyNeonTheme("lime");
    await supabase.auth.signOut().catch(() => {});
    navigate({ to: "/auth", replace: true });
  };

  return (
    <header className="sticky top-0 z-30 shrink-0 border-b bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
        <Logo />

        <nav className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3" aria-label="Secciones">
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
              to="/insignias"
              className={navItem}
              activeProps={{ className: navItemActive }}
              inactiveProps={{ className: hasUnseen ? navItemBadgeAlert : navItemInactive }}
            >
              Insignias
            </Link>
          </div>
          <InstallAppButton />
          <span className="hidden max-w-44 truncate text-xs text-muted-foreground lg:inline">
            {user.email}
          </span>
          <ThemeSettingsDialog userId={user.id} userMetadata={user.user_metadata} />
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
