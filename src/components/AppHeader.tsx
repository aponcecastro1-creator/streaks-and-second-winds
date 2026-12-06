import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { InstallAppButton } from "./InstallAppButton";
import { Logo } from "./Logo";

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
    <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur-md">
      <div className="mx-auto grid h-16 max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 sm:flex sm:justify-between sm:gap-4 sm:px-6">
        <Logo />
        <nav className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-3">
          <InstallAppButton />
          <Link
            to="/habitos"
            className="shrink-0 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:px-3 sm:text-sm"
            activeProps={{ className: "text-foreground" }}
            activeOptions={{ exact: true }}
          >
            Mis hábitos
          </Link>
          <Link
            to="/insignias"
            className="shrink-0 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:px-3 sm:text-sm"
            activeProps={{ className: "text-foreground" }}
          >
            Insignias
          </Link>
          <span className="hidden max-w-48 truncate text-xs text-muted-foreground md:inline">{user.email}</span>
          <Button variant="ghost" size="sm" onClick={signOut} aria-label="Cerrar sesión" className="shrink-0 px-2 sm:px-3">
            <LogOut />
            <span className="hidden sm:inline">Salir</span>
          </Button>
        </nav>
      </div>
    </header>
  );
}
