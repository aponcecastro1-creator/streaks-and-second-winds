import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { AppHeader } from "@/components/AppHeader";
import { BadgeNotificationProvider } from "@/components/badges/BadgeNotificationProvider";
import { MenuPager } from "@/components/MenuPager";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { supabase } from "@/integrations/supabase/client";
import {
  HABIT_REMINDERS_CHANGED_EVENT,
  syncAllHabitNotifications,
} from "@/lib/habit-reminders";
import { habitsQueryOptions } from "@/lib/habits-api";
import { applyNeonTheme, readNeonTheme } from "@/lib/neon-theme";
import {
  clearCachedAuthUser,
  hydrateQueryCacheFromOffline,
  isOfflineOrNetworkError,
  readCachedAuthUser,
  saveCachedAuthUser,
} from "@/lib/offline-sync";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

let backgroundVerificationInFlight = false;

async function verifySessionInBackground(): Promise<void> {
  if (backgroundVerificationInFlight) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  backgroundVerificationInFlight = true;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (data.user) {
      saveCachedAuthUser(data.user);
      return;
    }
    if (error && !isOfflineOrNetworkError(error)) {
      const status =
        typeof error === "object" && error !== null && "status" in error
          ? Number((error as { status: unknown }).status)
          : 0;
      if (status === 401 || status === 403) {
        clearCachedAuthUser();
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
        if (typeof window !== "undefined") {
          window.location.replace("/auth");
        }
      }
    }
  } catch {
    // Ignore transient network errors during background validation
  } finally {
    backgroundVerificationInFlight = false;
  }
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context, location }) => {
    const cachedUser = readCachedAuthUser();
    if (cachedUser) {
      saveCachedAuthUser(cachedUser);
      hydrateQueryCacheFromOffline(context.queryClient, cachedUser.id);
      void verifySessionInBackground();
      return { user: cachedUser };
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      throw redirect({ to: "/auth", search: { redirect: location.href } });
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const sessionUser = sessionData.session?.user ?? null;
    if (sessionUser) {
      saveCachedAuthUser(sessionUser);
      hydrateQueryCacheFromOffline(context.queryClient, sessionUser.id);
      void verifySessionInBackground();
      return { user: sessionUser };
    }

    const { data, error } = await supabase.auth.getUser();
    if (data.user) {
      saveCachedAuthUser(data.user);
      hydrateQueryCacheFromOffline(context.queryClient, data.user.id);
      return { user: data.user };
    }
    if (error && isOfflineOrNetworkError(error)) {
      const fallbackUser = readCachedAuthUser();
      if (fallbackUser) {
        hydrateQueryCacheFromOffline(context.queryClient, fallbackUser.id);
        return { user: fallbackUser };
      }
    }

    throw redirect({ to: "/auth", search: { redirect: location.href } });
  },
  component: AuthenticatedLayout,
});

function HabitNotificationsSync({ userId }: { userId: string }) {
  const { data: habits } = useQuery(habitsQueryOptions());
  const { today } = useToday();

  useEffect(() => {
    if (!habits) return;
    const sync = () => {
      void syncAllHabitNotifications({ userId, habits, today });
    };
    sync();

    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    window.addEventListener(HABIT_REMINDERS_CHANGED_EVENT, sync);
    document.addEventListener("visibilitychange", onVisible);
    const appListenerPromise = Capacitor.isNativePlatform()
      ? App.addListener("appStateChange", ({ isActive }) => {
          if (isActive) sync();
        })
      : null;

    return () => {
      window.removeEventListener(HABIT_REMINDERS_CHANGED_EVENT, sync);
      document.removeEventListener("visibilitychange", onVisible);
      if (appListenerPromise) {
        void appListenerPromise.then((handle) => handle.remove());
      }
    };
  }, [habits, today, userId]);

  return null;
}

function AuthenticatedLayout() {
  const { user } = Route.useRouteContext();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const normalized = pathname.replace(/\/$/, "");
  const isMainMenu =
    normalized === "/habitos" || normalized === "/tiempo" || normalized === "/insignias";
  const mainLayerRef = useRef<HTMLDivElement>(null);
  const detailScrollRef = useRef<HTMLDivElement>(null);
  const navStateRef = useRef({ normalized, isMainMenu, navigate });
  navStateRef.current = { normalized, isMainMenu, navigate };

  useEffect(() => {
    applyNeonTheme(readNeonTheme(user.id, user.user_metadata));
  }, [user.id, user.user_metadata]);

  useEffect(() => {
    if (mainLayerRef.current) {
      mainLayerRef.current.inert = !isMainMenu;
    }
  }, [isMainMenu]);

  useEffect(() => {
    if (!isMainMenu && detailScrollRef.current) {
      detailScrollRef.current.scrollTop = 0;
    }
  }, [isMainMenu, pathname]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = App.addListener("backButton", () => {
      const openNestedDialog = document.querySelector(
        '[role="dialog"]:not([data-habit-detail-root="true"]):not([data-state="closed"]), [role="alertdialog"]:not([data-state="closed"])',
      );
      if (openNestedDialog) {
        document.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            code: "Escape",
            bubbles: true,
            cancelable: true,
          }),
        );
        return;
      }

      const activeEvolution = document.querySelector(
        '[data-habit-detail-root="true"][data-habit-detail-active="true"]',
      );
      if (activeEvolution) {
        window.dispatchEvent(new CustomEvent("balance:close-habit-detail"));
        return;
      }

      const current = navStateRef.current;
      if (!current.isMainMenu) {
        void current.navigate({ to: "/habitos", replace: true });
        return;
      }
      if (current.normalized === "/tiempo" || current.normalized === "/insignias") {
        void current.navigate({ to: "/habitos" });
        return;
      }
      void App.minimizeApp();
    });
    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, []);

  return (
    <BadgeNotificationProvider userId={user.id}>
      <HabitNotificationsSync userId={user.id} />
      <div className="flex h-dvh flex-col overflow-hidden bg-glow">
        <AppHeader />
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div
            ref={mainLayerRef}
            aria-hidden={!isMainMenu}
            className={cn(
              "flex h-full w-full flex-col transition-[transform,opacity] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform",
              isMainMenu
                ? "translate-x-0 opacity-100"
                : "pointer-events-none -translate-x-3 opacity-0",
            )}
          >
            <MenuPager />
            <MobileBottomNav />
          </div>
          {!isMainMenu && (
            <div
              ref={detailScrollRef}
              key={pathname}
              className="detail-panel-enter absolute inset-0 z-10 overflow-y-auto overscroll-y-contain bg-glow"
            >
              <Outlet />
            </div>
          )}
        </div>
      </div>
    </BadgeNotificationProvider>
  );
}