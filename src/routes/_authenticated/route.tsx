import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { AppHeader } from "@/components/AppHeader";
import { MenuPager } from "@/components/MenuPager";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw redirect({ to: "/auth", search: { redirect: location.href } });
    }
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { pathname } = useLocation();
  const normalized = pathname.replace(/\/$/, "");
  const isMainMenu =
    normalized === "/habitos" || normalized === "/tiempo" || normalized === "/insignias";

  if (isMainMenu) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-glow">
        <AppHeader />
        <MenuPager />
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-glow">
      <AppHeader />
      <div className="menu-content">
        <Outlet />
      </div>
    </div>
  );
}