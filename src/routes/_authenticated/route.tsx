import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/AppHeader";
import { useMenuSwipe } from "@/hooks/use-menu-swipe";
import { Logo } from "@/components/Logo";

const NATIVE_CALLBACK_BASE = "com.axel.balance://auth-callback";

function isAndroidExternalBrowser(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  if (Capacitor.isNativePlatform()) return false;
  return /Android/i.test(navigator.userAgent);
}

function buildNativeSessionUrl(session: { access_token: string; refresh_token: string }): string {
  const hash = new URLSearchParams({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  }).toString();
  return `${NATIVE_CALLBACK_BASE}#${hash}`;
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
  const [nativeReturnUrl, setNativeReturnUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isAndroidExternalBrowser()) return;

    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled || !data.session) return;
      const target = buildNativeSessionUrl(data.session);
      setNativeReturnUrl(target);
      window.location.replace(target);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (nativeReturnUrl) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <Logo />
        <h1 className="text-xl font-bold">Sesión iniciada</h1>
        <p className="max-w-xs text-sm text-muted-foreground">
          Volviendo a Balance… Si no cambia automáticamente, toca el botón de abajo.
        </p>
        <a
          href={nativeReturnUrl}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground"
        >
          Volver a Balance
        </a>
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-glow" {...swipeHandlers}>
      <AppHeader />
      <div className="menu-content">
        <Outlet />
      </div>
    </div>
  );
}