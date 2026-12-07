import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { useMenuSwipe } from "@/hooks/use-menu-swipe";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
    beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session?.user) {
      throw redirect({ to: "/auth", search: { redirect: location.href } });
    }
    return { user: data.session.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const swipeHandlers = useMenuSwipe();
  return (
    <div className="min-h-screen overflow-x-clip bg-glow" {...swipeHandlers}>
      <AppHeader />
      <div className="menu-content">
        <Outlet />
      </div>
    </div>
  );
}
