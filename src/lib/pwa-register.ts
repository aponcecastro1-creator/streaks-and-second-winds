import { Capacitor } from "@capacitor/core";

/**
 * The single place that registers the app's service worker (/sw.js).
 * It refuses — and removes any stale registration — in dev, inside iframes,
 * on Lovable preview hosts, inside Capacitor native apps, and when the URL has ?sw=off.
 */
const SW_URL = "/sw.js";
const PROJECT_ID = "465df6ef-d09b-467f-8d2f-930c7ab33e4c";
const PREVIEW_ROOTS = ["lovable.app", "gpt-eng.com", "gptengineer.run"];

function isInIframe() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function isPreviewHost(hostname: string) {
  for (const root of PREVIEW_ROOTS) {
    if (!hostname.endsWith(`.${root}`)) continue;
    const label = hostname.slice(0, -(root.length + 1)).split(".")[0] ?? "";
    if (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label)) return true;
    if (label === `project--${PROJECT_ID}-dev`) return true;
  }
  if (hostname === "lovableproject.com" || hostname.endsWith(".lovableproject.com")) return true;
  if (hostname === "lovableproject-dev.com" || hostname.endsWith(".lovableproject-dev.com"))
    return true;
  if (hostname === "beta.lovable.dev" || hostname.endsWith(".beta.lovable.dev")) return true;
  return false;
}

async function unregisterAppWorkers() {
  if (!("serviceWorker" in navigator)) return;
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    regs
      .filter((r) => {
        const url = r.active?.scriptURL ?? r.waiting?.scriptURL ?? r.installing?.scriptURL ?? "";
        return url.endsWith(SW_URL);
      })
      .map((r) => r.unregister()),
  );
}

export function shouldRegisterServiceWorker(): boolean {
  if (Capacitor.isNativePlatform()) return false;
  if (!import.meta.env.PROD) return false;
  if (isInIframe()) return false;
  if (isPreviewHost(window.location.hostname.toLowerCase())) return false;
  if (new URLSearchParams(window.location.search).get("sw") === "off") return false;
  return true;
}

export async function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (!shouldRegisterServiceWorker()) {
    await unregisterAppWorkers().catch(() => {});
    return;
  }
  try {
    await navigator.serviceWorker.register(SW_URL, { scope: "/" });
  } catch (error) {
    console.warn("No se pudo activar el modo sin conexión", error);
  }
}
