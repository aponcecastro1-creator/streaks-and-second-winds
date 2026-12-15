import { Toaster } from "@/components/ui/sonner";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { registerNativeOAuthListener } from "@/lib/native-oauth";
import {
  applyNeonTheme,
  clearActiveNeonTheme,
  readActiveNeonTheme,
  readNeonTheme,
} from "@/lib/neon-theme";
import {
  clearCachedAuthUser,
  registerOfflineSyncListener,
  saveCachedAuthUser,
  syncOfflineQueue,
} from "@/lib/offline-sync";
import { registerServiceWorker } from "@/lib/pwa-register";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

const GOOGLE_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Instrument+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap";
const GOOGLE_FONTS_LINK_ID = "balance-google-fonts";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página no encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          La página que buscas no existe o se ha movido.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Ir al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Esta página no se pudo cargar
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Algo salió mal. Intenta de nuevo o vuelve al inicio.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Reintentar
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Ir al inicio
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Never add og:image or twitter:image here: every page without its own would inherit it.
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1, maximum-scale=1.0, user-scalable=no, viewport-fit=cover",
      },
      { name: "theme-color", content: "#12151e" },
      { name: "application-name", content: "Balance" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Balance" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { title: "Balance — Hábitos que avanzan o retroceden" },
      {
        name: "description",
        content: "Registra hábitos gamificados: avanza al marcarlos, retrocede si los abandonas.",
      },
      { property: "og:title", content: "Balance — Hábitos que avanzan o retroceden" },
      {
        property: "og:description",
        content: "Registra hábitos gamificados: avanza al marcarlos, retrocede si los abandonas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "icon", href: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.json" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    applyNeonTheme(readActiveNeonTheme());
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const ensureGoogleFonts = () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      if (document.getElementById(GOOGLE_FONTS_LINK_ID)) return;
      const link = document.createElement("link");
      link.id = GOOGLE_FONTS_LINK_ID;
      link.rel = "stylesheet";
      link.href = GOOGLE_FONTS_URL;
      document.head.appendChild(link);
    };
    ensureGoogleFonts();
    window.addEventListener("online", ensureGoogleFonts);
    return () => window.removeEventListener("online", ensureGoogleFonts);
  }, []);

  useEffect(() => {
    void registerServiceWorker();
  }, []);

  useEffect(() => {
    return registerNativeOAuthListener();
  }, []);

  useEffect(() => {
    return registerOfflineSyncListener(queryClient);
  }, [queryClient]);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        clearCachedAuthUser();
        clearActiveNeonTheme();
        applyNeonTheme("lime");
      } else if (session?.user) {
        saveCachedAuthUser(session.user);
        applyNeonTheme(readNeonTheme(session.user.id, session.user.user_metadata));
      }

      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        void syncOfflineQueue(queryClient);
      }

      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <Toaster
        position="bottom-center"
        visibleToasts={1}
        duration={2400}
        offset={{ bottom: "1.5rem" }}
        mobileOffset={{ bottom: "calc(env(safe-area-inset-bottom) + 4.75rem)" }}
      />
    </QueryClientProvider>
  );
}
