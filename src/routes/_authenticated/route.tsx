import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppHeader } from "@/components/AppHeader";
import { MenuPager } from "@/components/MenuPager";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { supabase } from "@/integrations/supabase/client";
import { syncNativeMissionReminders } from "@/lib/mission-reminders";
import {
  missionCompletionsQueryOptions,
  missionsQueryOptions,
  objectivesQueryOptions,
} from "@/lib/missions-api";
import { isOfflineOrNetworkError } from "@/lib/offline-sync";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const sessionUser = sessionData.session?.user ?? null;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (sessionUser) return { user: sessionUser };
      throw redirect({ to: "/auth", search: { redirect: location.href } });
    }

    const { data, error } = await supabase.auth.getUser();
    if (data.user) {
      return { user: data.user };
    }

    if (sessionUser && error && isOfflineOrNetworkError(error)) {
      return { user: sessionUser };
    }

    throw redirect({ to: "/auth", search: { redirect: location.href } });
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { pathname } = useLocation();
  const queryClient = useQueryClient();

  useEffect(() => {
    let active = true;
    void Promise.all([
      queryClient.ensureQueryData(objectivesQueryOptions()),
      queryClient.ensureQueryData(missionsQueryOptions()),
      queryClient.ensureQueryData(missionCompletionsQueryOptions()),
    ])
      .then(([objectives, missions, completions]) => {
        if (active) {
          void syncNativeMissionReminders(missions, objectives, completions);
        }
      })
      .catch(() => {
        // Offline cache handles sync on next reload
      });
    return () => {
      active = false;
    };
  }, [queryClient]);

  const normalized = pathname.replace(/\/$/, "");
  const isMainMenu =
    normalized === "/habitos" ||
    normalized === "/tiempo" ||
    normalized === "/calendario" ||
    normalized === "/misiones";

  if (isMainMenu) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-glow">
        <AppHeader />
        <MenuPager />
        <MobileBottomNav />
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