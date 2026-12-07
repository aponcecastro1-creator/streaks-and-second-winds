import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { useMenuSwipe } from "@/hooks/use-menu-swipe";

const NATIVE_CALLBACK_BASE = "com.axel.balance://auth-callback";

function buildNativeCallbackUrl(): string | null {
  if (typeof window === "undefined") return null;

  const { search, hash } = window.location;
  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));

  const hasAuthParams =
    searchParams.has("code") ||
    searchParams.has("access_token") ||
    searchParams.has("refresh_token") ||
    hashParams.has("access_token") ||
    hashParams.has("refresh_token");

  if (!hasAuthParams) return null;

  const target = new URL(NATIVE_CALLBACK_BASE);
  searchParams.forEach((value, key) => {
    target.searchParams.set(key, value);
  });
  if (hash && hash !== "#") {
    target.hash = hash.startsWith("#") ? hash : `#${hash}`;
  }

  return target.toString();
}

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

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;

    const nativeUrl = buildNativeCallbackUrl();
    if (nativeUrl) {
      window.location.replace(nativeUrl);
    }
  }, []);

  return (
    <div className="min-h-screen overflow-x-clip bg-glow" {...swipeHandlers}>
      <AppHeader />
      <div className="menu-content">
        <Outlet />
      </div>
    </div>
  );
}