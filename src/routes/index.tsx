import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowRight, Check, Minus, Moon, Scale, Target } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { InstallAppButton } from "@/components/InstallAppButton";
import { Logo } from "@/components/Logo";
import { PhaseBadge } from "@/components/habit/PhaseBadge";
import { TugTrack } from "@/components/habit/TugTrack";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { clampValue, describePhase, getPhase } from "@/lib/habit-engine";
import { readCachedAuthUser, saveCachedAuthUser } from "@/lib/offline-sync";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    if (readCachedAuthUser()) {
      throw redirect({ to: "/habitos", replace: true });
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      saveCachedAuthUser(data.session.user);
      throw redirect({ to: "/habitos", replace: true });
    }
  },
  head: () => ({
    meta: [
      { title: "Balance — Hábitos que avanzan o retroceden" },
      {
        name: "description",
        content:
          "Hábitos gamificados: cada día marcado te acerca a tu mejor versión, cada día olvidado te acerca a tu peor versión.",
      },
      { property: "og:title", content: "Balance — Hábitos que avanzan o retroceden" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content:
          "Cada día marcado te acerca a tu mejor versión; cada día olvidado, a tu peor versión.",
      },
    ],
  }),
  component: Landing,
});

const DEMO_GOAL = 64;

function Landing() {
  const [signedIn, setSignedIn] = useState(() => readCachedAuthUser() !== null);
  const [value, setValue] = useState(12);

  useEffect(() => {
    if (readCachedAuthUser()) {
      setSignedIn(true);
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) saveCachedAuthUser(data.session.user);
      setSignedIn(!!data.session);
    });
  }, []);

  const phase = getPhase(value, DEMO_GOAL);
  const ctaTo = signedIn ? "/habitos" : "/auth";

  return (
    <div className="min-h-screen overflow-x-hidden bg-grid">
      <div className="bg-glow pt-[env(safe-area-inset-top)]">
        <header className="mx-auto grid h-16 max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 sm:flex sm:justify-between sm:px-6">
          <Logo />
          <div className="flex shrink-0 items-center gap-2">
            <InstallAppButton />
            <Button asChild variant={signedIn ? "progress" : "ghost"} size="sm">
              <Link to={ctaTo}>{signedIn ? "Mis hábitos" : "Entrar"}</Link>
            </Button>
          </div>
        </header>

        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-20">
          <div className="mx-auto max-w-3xl text-center animate-rise">
            <p className="inline-flex items-center gap-2 rounded-full border bg-card/60 px-3 py-1 font-mono text-xs uppercase tracking-widest text-muted-foreground">
              <Scale className="h-3.5 w-3.5 text-midpoint" /> Hábitos con consecuencias
            </p>
            <h1 className="mt-6 text-5xl font-extrabold leading-[1.02] sm:text-7xl">
              Cada día inclina
              <br />
              <span className="text-gradient-balance">la balanza.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
              Marca tu hábito y avanzas hacia quien quieres ser. Olvídalo un día y retrocedes, solo,
              hacia tu peor versión.
            </p>
            <div className="mt-8 flex justify-center">
              <Button asChild variant="hero" size="xl">
                <Link to={ctaTo}>
                  {signedIn ? "Ir a mis hábitos" : "Crear mi primera balanza"} <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>

          {/* Interactive demo */}
          <div
            className="mx-auto mt-16 max-w-3xl animate-rise rounded-3xl border bg-card p-6 shadow-card sm:p-8"
            style={{ animationDelay: "150ms" }}
          >
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                  Pruébalo
                </p>
                <h2 className="text-xl font-bold">Practicar guitarra · mejor versión en 64 días</h2>
              </div>
              <PhaseBadge phase={phase} />
            </div>

            <TugTrack
              value={value}
              goal={DEMO_GOAL}
              identityLabel="Saber tocar un instrumento"
              counterpartLabel="Sin talento musical"
              size="lg"
            />
            <p className="mt-4 min-h-10 text-center text-sm text-muted-foreground">
              {describePhase(phase.key, "Saber tocar un instrumento", "Sin talento musical")}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Button
                variant="progress"
                className="h-auto min-h-9 whitespace-normal px-2 py-2 text-xs sm:px-4 sm:text-sm"
                onClick={() => setValue((v) => clampValue(v + 1, DEMO_GOAL))}
              >
                <Check /> Marcar día
              </Button>
              <Button
                variant="regress"
                className="h-auto min-h-9 whitespace-normal px-2 py-2 text-xs sm:px-4 sm:text-sm"
                onClick={() => setValue((v) => clampValue(v - 1, DEMO_GOAL))}
              >
                <Moon /> Pasa un día
              </Button>
              <Button
                variant="outline"
                className="h-auto min-h-9 whitespace-normal px-2 py-2 text-xs sm:px-4 sm:text-sm"
                onClick={() => setValue((v) => clampValue(v + 7, DEMO_GOAL))}
              >
                +1 semana constante
              </Button>
              <Button
                variant="outline"
                className="h-auto min-h-9 whitespace-normal px-2 py-2 text-xs sm:px-4 sm:text-sm"
                onClick={() => setValue((v) => clampValue(v - 7, DEMO_GOAL))}
              >
                1 semana abandonado
              </Button>
            </div>
          </div>
        </section>
      </div>

      <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <div className="grid gap-4 md:grid-cols-3">
          <Rule
            icon={<Check className="h-5 w-5" />}
            tone="progress"
            title="Marcas, avanzas"
            text="Cada día que marcas el hábito suma +1 y te acerca a la persona que quieres ser."
          />
          <Rule
            icon={<Minus className="h-5 w-5" />}
            tone="regress"
            title="Olvidas, retrocedes"
            text="Si termina el día sin marcar, el hábito resta −1 automáticamente. Sin excusas."
          />
          <Rule
            icon={<Target className="h-5 w-5" />}
            tone="midpoint"
            title="Dos destinos"
            text="Llega a tu mejor versión y el hábito queda establecido. Abandónalo y llegarás a tu peor versión."
          />
        </div>
      </section>
    </div>
  );
}

function Rule({
  icon,
  title,
  text,
  tone,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  tone: "progress" | "regress" | "midpoint";
}) {
  const toneClass =
    tone === "progress"
      ? "bg-progress/10 text-progress border-progress/30"
      : tone === "regress"
        ? "bg-regress/10 text-regress border-regress/30"
        : "bg-midpoint/10 text-midpoint border-midpoint/30";
  return (
    <div className="rounded-2xl border bg-card p-6">
      <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${toneClass}`}>
        {icon}
      </div>
      <h3 className="mt-4 text-lg font-bold">{title}</h3>
      <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
