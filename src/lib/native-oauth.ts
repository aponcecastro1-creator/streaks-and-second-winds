import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

const OAUTH_INITIATE_URL = "https://streaks-and-second-winds.lovable.app/~oauth/initiate";
const NATIVE_OAUTH_REDIRECT_URI = "lovable://oauth-callback";
const OAUTH_STATE_KEY = "balance:native-oauth-state";

let lastHandledUrl: string | null = null;

function generateState(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export async function startNativeOAuth(provider: "google" | "lovable"): Promise<void> {
  const state = generateState();
  try {
    localStorage.setItem(OAUTH_STATE_KEY, state);
  } catch {
    // Ignore storage quota errors
  }

  const params = new URLSearchParams({
    provider,
    redirect_uri: NATIVE_OAUTH_REDIRECT_URI,
    state,
  });

  await Browser.open({
    url: `${OAUTH_INITIATE_URL}?${params.toString()}`,
  });
}

export async function handleNativeOAuthUrl(url: string): Promise<boolean> {
  if (!url || url === lastHandledUrl) return false;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  const isLovableCallback = parsed.protocol === "lovable:" && parsed.host === "oauth-callback";
  const isBalanceCallback =
    parsed.protocol === "com.balance.habitos:" && parsed.host === "auth-callback";
  if (!isLovableCallback && !isBalanceCallback) return false;

  lastHandledUrl = url;
  await Browser.close().catch(() => {});

  const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ""));
  const queryParams = parsed.searchParams;
  const getParam = (key: string) => hashParams.get(key) ?? queryParams.get(key);

  const expectedState = localStorage.getItem(OAUTH_STATE_KEY);
  const returnedState = getParam("state");
  if (expectedState && returnedState && expectedState !== returnedState) {
    toast.error("La sesión de inicio expiró o no coincide. Intenta de nuevo.");
    return true;
  }
  try {
    localStorage.removeItem(OAUTH_STATE_KEY);
  } catch {
    // Ignore storage errors
  }

  const error = getParam("error_description") ?? getParam("error");
  if (error) {
    toast.error("No se pudo iniciar sesión. Inténtalo de nuevo.");
    return true;
  }

  const access_token = getParam("access_token");
  const refresh_token = getParam("refresh_token");
  if (access_token && refresh_token) {
    const { error: sessionError } = await supabase.auth.setSession({
      access_token,
      refresh_token,
    });
    if (sessionError) {
      toast.error("No se pudo guardar la sesión.");
    }
    return true;
  }

  const code = getParam("code");
  if (code) {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) {
      toast.error("No se pudo completar el inicio de sesión.");
    }
    return true;
  }

  toast.error("No se recibieron los datos de sesión.");
  return true;
}

export function registerNativeOAuthListener(): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};

  void SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {});

  let active = true;
  const listenerPromise = App.addListener("appUrlOpen", ({ url }) => {
    if (active) void handleNativeOAuthUrl(url);
  });

  const backListenerPromise = App.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      void App.minimizeApp();
    }
  });

  void App.getLaunchUrl().then((launch) => {
    if (active && launch?.url) {
      void handleNativeOAuthUrl(launch.url);
    }
  });

  return () => {
    active = false;
    void listenerPromise.then((handle) => handle.remove());
    void backListenerPromise.then((handle) => handle.remove());
  };
}
