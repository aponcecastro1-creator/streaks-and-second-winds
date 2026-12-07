import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { TugTrack } from "@/components/habit/TugTrack";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { safeRedirect } from "@/lib/safe-redirect";
import { cn } from "@/lib/utils";

const NATIVE_REDIRECT_URL = "com.axel.balance://auth-callback";
const WEB_BRIDGE_URL = "https://streaks-and-second-winds.lovable.app/auth?native_bridge=1";

function bounceSessionToNativeApp(session: { access_token: string; refresh_token: string }) {
  const hash = new URLSearchParams({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  }).toString();
  window.location.replace(`${NATIVE_REDIRECT_URL}#${hash}`);
}

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { redirect?: string; native_bridge?: string } => ({
    ...(typeof search["redirect"] === "string" ? { redirect: search["redirect"] } : {}),
    ...(search["native_bridge"] !== undefined
      ? { native_bridge: String(search["native_bridge"]) }
      : {}),
  }),
  beforeLoad: async ({ search }) => {
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      if (search.native_bridge === "1" && !Capacitor.isNativePlatform() && typeof window !== "undefined") {
        bounceSessionToNativeApp(data.session);
        return;
      }
      throw redirect({ href: safeRedirect(search.redirect) });
    }
  },
  head: () => ({
    meta: [
      { title: "Entrar — Balance" },
      { name: "description", content: "Inicia sesión o crea tu cuenta para registrar tus hábitos en Balance." },
      { property: "og:title", content: "Entrar — Balance" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:description", content: "Inicia sesión o crea tu cuenta para registrar tus hábitos." },
    ],
  }),
  component: AuthPage,
});

function GoogleLogo() {
  return (
    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="!size-[18px]">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function AuthPage() {
  const router = useRouter();
  const search = Route.useSearch();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [bridgeFallbackUrl, setBridgeFallbackUrl] = useState<string | null>(null);

  useEffect(() => {
    if (search.native_bridge !== "1" || Capacitor.isNativePlatform()) return;

    const handleSession = (session: { access_token: string; refresh_token: string } | null) => {
      if (!session) return;
      const hash = new URLSearchParams({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      }).toString();
      const target = `${NATIVE_REDIRECT_URL}#${hash}`;
      setBridgeFallbackUrl(target);
      window.location.replace(target);
    };

    void supabase.auth.getSession().then(({ data }) => handleSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      handleSession(session);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [search.native_bridge]);

  const goNext = async () => {
    router.history.push(safeRedirect(search.redirect));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await goNext();
      } else {
        const redirectUrl = Capacitor.isNativePlatform()
          ? NATIVE_REDIRECT_URL
          : `${window.location.origin}/auth`;
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectUrl },
        });
        if (error) throw error;
        if (data.session) await goNext();
        else setSentTo(email);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(
        msg.includes("Invalid login")
          ? "Correo o contraseña incorrectos."
          : msg.includes("already registered")
            ? "Ese correo ya tiene una cuenta. Inicia sesión."
            : msg || "No se pudo completar. Inténtalo de nuevo.",
      );
    } finally {
      setBusy(false);
    }
  };

  const oauth = async (provider: "google" | "lovable") => {
    setBusy(true);
    try {
      if (Capacitor.isNativePlatform() && provider === "google") {
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: WEB_BRIDGE_URL,
            skipBrowserRedirect: true,
          },
        });
        if (error) throw error;
        if (data?.url) {
          await Browser.open({ url: data.url });
        }
        return;
      }

      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: `${window.location.origin}/auth`,
      });
      if (result.error) {
        toast.error("No se pudo iniciar sesión. Inténtalo de nuevo.");
        return;
      }
      if (result.redirected) return;
      await goNext();
    } catch {
      toast.error("No se pudo iniciar sesión. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  if (bridgeFallbackUrl) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <Logo />
        <h1 className="text-xl font-bold">Sesión iniciada</h1>
        <p className="max-w-xs text-sm text-muted-foreground">
          Si no vuelves automáticamente a la aplicación, toca el botón de abajo.
        </p>
        <a
          href={bridgeFallbackUrl}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground"
        >
          Volver a Balance
        </a>
      </div>
    );
  }

  return (
    <div className="grid min-h-dvh overflow-x-hidden bg-grid pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden border-r bg-card/40 p-10 lg:flex">
        <Logo />
        <div className="space-y-8">
          <h2 className="max-w-md text-4xl font-extrabold leading-tight">
            Cada día inclina la balanza <span className="text-gradient-balance">hacia un lado.</span>
          </h2>
          <div className="rounded-2xl border bg-card p-6 shadow-card">
            <TugTrack value={18} goal={64} identityLabel="Músico" counterpartLabel="Sin talento musical" size="lg" />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">Marca y avanzas. Olvida y retrocedes.</p>
      </div>

      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm animate-rise">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>

          {sentTo ? (
            <div className="space-y-4 rounded-2xl border bg-card p-6 shadow-card">
              <h1 className="text-2xl font-bold">Revisa tu correo</h1>
              <p className="text-sm text-muted-foreground">
                Enviamos un enlace de confirmación a <span className="text-foreground [overflow-wrap:anywhere]">{sentTo}</span>. Ábrelo
                para activar tu cuenta y empezar.
              </p>
              <Button variant="outline" className="w-full" onClick={() => { setSentTo(null); setMode("signin"); }}>
                Volver a iniciar sesión
              </Button>
            </div>
          ) : (
            <>
              <h1 className="text-3xl font-extrabold">{mode === "signin" ? "Bienvenido de vuelta" : "Crea tu cuenta"}</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {mode === "signin" ? "Tus hábitos te esperan. ¿Hacia qué lado irá hoy?" : "Empieza en el punto medio. Tú decides el rumbo."}
              </p>

              <div className="mt-6 flex rounded-lg border bg-muted p-1">
                {(["signin", "signup"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={cn(
                      "flex-1 rounded-md py-1.5 text-sm font-medium transition-colors",
                      mode === m ? "bg-card text-foreground shadow-card" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {m === "signin" ? "Entrar" : "Crear cuenta"}
                  </button>
                ))}
              </div>

              <div className="mt-6 space-y-2.5">
                <Button type="button" variant="google" className="h-10 w-full" disabled={busy} onClick={() => oauth("google")}>
                  <GoogleLogo />
                  Continuar con Google
                </Button>
                <Button type="button" variant="outline" className="h-10 w-full" disabled={busy} onClick={() => oauth("lovable")}>
                  <LovableMark className="!size-[18px]" />
                  Continuar con Lovable
                </Button>
              </div>

              <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />o con tu correo<span className="h-px flex-1 bg-border" />
              </div>

              <form onSubmit={onSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Correo</Label>
                  <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Contraseña</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="hero" size="lg" className="w-full" disabled={busy}>
                  {busy ? "Un momento…" : mode === "signin" ? "Entrar" : "Crear cuenta"}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}