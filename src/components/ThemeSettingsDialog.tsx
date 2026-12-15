import { Check, Palette } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  NEON_THEMES,
  persistNeonThemeForSession,
  readNeonTheme,
  type NeonThemeId,
} from "@/lib/neon-theme";
import { cn } from "@/lib/utils";

interface Props {
  userId: string;
  userMetadata?: Record<string, unknown> | null;
}

export function ThemeSettingsDialog({ userId, userMetadata }: Props) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<NeonThemeId>(() =>
    readNeonTheme(userId, userMetadata),
  );

  useEffect(() => {
    setSelected(readNeonTheme(userId, userMetadata));
  }, [userId, userMetadata, open]);

  const selectTheme = (themeId: NeonThemeId) => {
    setSelected(themeId);
    persistNeonThemeForSession(themeId, userId);

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(10);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Personalizar color neón"
          title="Color principal"
          className="h-9 w-9 shrink-0"
        >
          <Palette className="h-4 w-4 text-progress" />
        </Button>
      </DialogTrigger>

      <DialogContent className="w-[calc(100vw-2rem)] max-w-md gap-4 rounded-2xl p-5 sm:p-6">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="flex items-center gap-2 font-display text-xl">
            <Palette className="h-5 w-5 shrink-0 text-progress" />
            <span>Color principal</span>
          </DialogTitle>
          <DialogDescription className="text-left">
            Elige el color neón principal de la app. Se guarda automáticamente en tu sesión.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2.5" role="radiogroup" aria-label="Color neón principal">
          {NEON_THEMES.map((option) => {
            const active = selected === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => selectTheme(option.id)}
                className={cn(
                  "flex min-h-[62px] w-full cursor-pointer touch-manipulation items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99]",
                  active
                    ? "border-progress/70 bg-progress/10 shadow-sm"
                    : "border-border bg-card/60 hover:border-foreground/25 hover:bg-card",
                )}
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span
                    aria-hidden="true"
                    className="h-9 w-9 shrink-0 rounded-full border border-white/20 transition-transform"
                    style={{
                      backgroundColor: option.swatchHex,
                      boxShadow: `0 0 18px -2px ${option.glowRgba}`,
                    }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-foreground">
                      {option.label}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {option.description}
                    </div>
                  </div>
                </div>

                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors",
                    active
                      ? "border-progress bg-progress text-progress-foreground"
                      : "border-border bg-transparent text-transparent",
                  )}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </span>
              </button>
            );
          })}
        </div>

        <p className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          Los colores de <span className="font-semibold text-regress">Peor versión</span>,{" "}
          <span className="font-semibold text-midpoint">racha</span> y tus medallas se mantienen fijos.
        </p>

        <Button
          type="button"
          variant="progress"
          className="w-full"
          onClick={() => setOpen(false)}
        >
          Listo
        </Button>
      </DialogContent>
    </Dialog>
  );
}