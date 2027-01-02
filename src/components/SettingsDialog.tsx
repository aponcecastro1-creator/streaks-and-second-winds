import { Capacitor } from "@capacitor/core";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  LogOut,
  Moon,
  Palette,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  isNotificationPermissionGranted,
  readAllHabitReminders,
  readHabitReminderPreferences,
  requestFriendlyNotificationPermission,
  saveHabitReminder,
  saveHabitReminderPreferences,
  type HabitReminderMap,
  type HabitReminderPreferences,
} from "@/lib/habit-reminders";
import { HabitIcon } from "@/lib/habit-icons";
import {
  HABIT_PRIORITIES,
  countHabitsByPriority,
  normalizeHabitPriority,
  type HabitPriority,
} from "@/lib/habit-priority";
import {
  habitsQueryOptions,
  useUpdateHabitPriority,
  type HabitWithChecks,
} from "@/lib/habits-api";
import {
  NEON_THEMES,
  persistNeonThemeForSession,
  readNeonTheme,
  type NeonThemeId,
} from "@/lib/neon-theme";
import { cn } from "@/lib/utils";

type SettingsView = "menu" | "reminders" | "appearance" | "priorities";

interface Props {
  userId: string;
  userEmail?: string | null;
  userMetadata?: Record<string, unknown> | null;
  onSignOut: () => void | Promise<void>;
}

const MIN_DAYS_OPTIONS = [2, 3, 4, 5] as const;

export function SettingsDialog({ userId, userEmail, userMetadata, onSignOut }: Props) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<SettingsView>("menu");
  const [selectedTheme, setSelectedTheme] = useState<NeonThemeId>(() =>
    readNeonTheme(userId, userMetadata),
  );
  const [prefs, setPrefs] = useState<HabitReminderPreferences>(() =>
    readHabitReminderPreferences(userId),
  );
  const [habitReminders, setHabitReminders] = useState<HabitReminderMap>(() =>
    readAllHabitReminders(userId),
  );
  const [notifAllowed, setNotifAllowed] = useState(true);

  const { data: habits = [] } = useQuery({
    ...habitsQueryOptions(),
    enabled: open && (view === "menu" || view === "reminders" || view === "priorities"),
  });
  const updatePriority = useUpdateHabitPriority();
  const priorityCounts = countHabitsByPriority(habits);
  const prioritiesSummary =
    habits.length > 0
      ? `${priorityCounts.vital} Vital · ${priorityCounts.enfoque} Enfoque · ${priorityCounts.crecimiento} Crec.`
      : "Organiza tus hábitos en 3 niveles";

  const handleChangePriority = (habit: HabitWithChecks, priority: HabitPriority) => {
    if (normalizeHabitPriority(habit.priority) === priority) return;
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(10);
    }
    updatePriority.mutate(
      { habit, priority },
      {
        onError: () => {
          toast.error("No se pudo actualizar la clasificación.");
        },
      },
    );
  };

  useEffect(() => {
    if (!open) {
      setView("menu");
      return;
    }
    setSelectedTheme(readNeonTheme(userId, userMetadata));
    setPrefs(readHabitReminderPreferences(userId));
    setHabitReminders(readAllHabitReminders(userId));
    if (Capacitor.isNativePlatform()) {
      void isNotificationPermissionGranted().then(setNotifAllowed);
    } else {
      setNotifAllowed(true);
    }
  }, [open, userId, userMetadata]);

  const updatePrefs = (patch: Partial<HabitReminderPreferences>) => {
    const next = saveHabitReminderPreferences(userId, patch);
    setPrefs(next);
  };

  const updateHabitReminder = (habitId: string, enabled: boolean, time: string) => {
    saveHabitReminder(userId, habitId, { enabled, time });
    setHabitReminders(readAllHabitReminders(userId));
  };

  const selectTheme = (themeId: NeonThemeId) => {
    setSelectedTheme(themeId);
    persistNeonThemeForSession(themeId, userId);
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(10);
    }
  };

  const activeTheme = NEON_THEMES.find((t) => t.id === selectedTheme) ?? NEON_THEMES[0]!;

  const remindersSummary = (() => {
    const parts: string[] = [];
    if (prefs.dangerEnabled) parts.push(`Retroceso ${prefs.dangerTime}`);
    if (prefs.nightlyEnabled) parts.push(`Nocturno ${prefs.nightlyTime}`);
    return parts.length > 0 ? parts.join(" · ") : "Alertas generales desactivadas";
  })();

  const handleSignOut = () => {
    setOpen(false);
    void onSignOut();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Configuración"
          title="Configuración"
          className="h-9 w-9 shrink-0"
        >
          <Settings className="h-4.5 w-4.5" />
        </Button>
      </DialogTrigger>

      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-md grid-cols-[minmax(0,1fr)] gap-4 overflow-x-hidden overflow-y-auto rounded-2xl p-4 sm:p-6">
        {view === "menu" && (
          <>
            <DialogHeader className="min-w-0 pr-8 text-left">
              <DialogTitle className="flex items-center gap-2 font-display text-xl">
                <Settings className="h-5 w-5 shrink-0 text-progress" />
                <span>Configuración</span>
              </DialogTitle>
              <DialogDescription className="truncate text-left">
                {userEmail || "Administra tus alertas, apariencia y cuenta."}
              </DialogDescription>
            </DialogHeader>

            <div className="grid min-w-0 gap-2">
              <button
                type="button"
                onClick={() => setView("reminders")}
                className="flex w-full min-w-0 cursor-pointer touch-manipulation items-center justify-between gap-3 rounded-2xl border border-border bg-card/60 p-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-card"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-midpoint/35 bg-midpoint/10 text-midpoint">
                    <Bell className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-foreground">
                      Recordatorios
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{remindersSummary}</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>

              <button
                type="button"
                onClick={() => setView("priorities")}
                className="flex w-full min-w-0 cursor-pointer touch-manipulation items-center justify-between gap-3 rounded-2xl border border-border bg-card/60 p-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-card"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/10 text-sky-300">
                    <SlidersHorizontal className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-foreground">
                      Clasificación de hábitos
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {prioritiesSummary}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>

              <button
                type="button"
                onClick={() => setView("appearance")}
                className="flex w-full min-w-0 cursor-pointer touch-manipulation items-center justify-between gap-3 rounded-2xl border border-border bg-card/60 p-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-card"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-progress/35 bg-progress/10 text-progress"
                    style={{ boxShadow: `0 0 14px -4px ${activeTheme.glowRgba}` }}
                  >
                    <Palette className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-foreground">
                      Apariencia y temas
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {activeTheme.label}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            </div>

            <div className="mt-2 border-t pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={handleSignOut}
                className="w-full justify-center gap-2 border-regress/35 text-regress hover:bg-regress/10 hover:text-regress"
              >
                <LogOut className="h-4 w-4" />
                Cerrar sesión
              </Button>
            </div>
          </>
        )}

        {view === "reminders" && (
          <>
            <DialogHeader className="min-w-0 pr-8 text-left">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setView("menu")}
                  aria-label="Volver a configuración"
                  className="-ml-2 h-8 w-8 shrink-0"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <DialogTitle className="font-display text-xl">Recordatorios</DialogTitle>
              </div>
              <DialogDescription className="text-left">
                Personaliza tus alertas generales y la hora de cada hábito.
              </DialogDescription>
            </DialogHeader>

            {Capacitor.isNativePlatform() && !notifAllowed && (
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-midpoint/45 bg-midpoint/10 p-3">
                <p className="min-w-0 flex-1 text-xs text-muted-foreground">
                  Activa las notificaciones para recibir estas alertas en tu teléfono.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void requestFriendlyNotificationPermission().then(setNotifAllowed)
                  }
                  className="shrink-0 text-xs"
                >
                  Activar
                </Button>
              </div>
            )}

            <div className="min-w-0 space-y-3">
              {/* Advertencia de retroceso (2+ días) */}
              <div className="min-w-0 space-y-3 rounded-2xl border border-regress/35 bg-card/60 p-3.5">
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-regress" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        Advertencia de retroceso
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Avisa si algún hábito lleva {prefs.dangerMinDays}+ días sin marcar.
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={prefs.dangerEnabled}
                    onCheckedChange={(checked) => updatePrefs({ dangerEnabled: checked })}
                    aria-label="Activar advertencia de retroceso"
                    className="shrink-0"
                  />
                </div>

                {prefs.dangerEnabled && (
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border/60 pt-3">
                    <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                      Hora
                      <Input
                        type="time"
                        value={prefs.dangerTime}
                        onChange={(e) => updatePrefs({ dangerTime: e.target.value })}
                        className="h-8 w-[9.25rem] shrink-0 px-2.5 font-mono text-xs"
                      />
                    </label>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="mr-1 text-xs text-muted-foreground">Desde</span>
                      {MIN_DAYS_OPTIONS.map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => updatePrefs({ dangerMinDays: days })}
                          className={cn(
                            "h-7 min-w-7 shrink-0 cursor-pointer touch-manipulation rounded-md border px-1.5 font-mono text-xs font-semibold transition-colors",
                            prefs.dangerMinDays === days
                              ? "border-regress bg-regress/15 text-regress"
                              : "border-border bg-transparent text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {days}d
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Recordatorio nocturno general */}
              <div className="min-w-0 space-y-3 rounded-2xl border border-midpoint/35 bg-card/60 p-3.5">
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Moon className="h-4 w-4 shrink-0 text-midpoint" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        Recordatorio nocturno
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Solo avisa si quedan hábitos pendientes hoy.
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={prefs.nightlyEnabled}
                    onCheckedChange={(checked) => updatePrefs({ nightlyEnabled: checked })}
                    aria-label="Activar recordatorio nocturno"
                    className="shrink-0"
                  />
                </div>

                {prefs.nightlyEnabled && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                    <span className="text-xs text-muted-foreground">Hora del aviso</span>
                    <Input
                      type="time"
                      value={prefs.nightlyTime}
                      onChange={(e) => updatePrefs({ nightlyTime: e.target.value })}
                      className="h-8 w-[9.25rem] shrink-0 px-2.5 font-mono text-xs"
                    />
                  </div>
                )}
              </div>

              {/* Recordatorios individuales por hábito */}
              {habits.length > 0 && (
                <div className="min-w-0 space-y-2 pt-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Por hábito
                  </h3>
                  <div className="min-w-0 space-y-2">
                    {habits.map((habit) => {
                      const setting = habitReminders[habit.id] ?? {
                        enabled: false,
                        time: "09:00",
                      };
                      return (
                        <div
                          key={habit.id}
                          className="min-w-0 rounded-xl border border-border bg-card/40 px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center justify-between gap-2.5">
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <HabitIcon
                                name={habit.icon}
                                className="h-4 w-4 shrink-0 text-muted-foreground"
                              />
                              <span className="truncate text-sm font-medium">{habit.name}</span>
                            </div>
                            <Switch
                              checked={setting.enabled}
                              onCheckedChange={(checked) =>
                                updateHabitReminder(habit.id, checked, setting.time)
                              }
                              aria-label={`Recordatorio para ${habit.name}`}
                              className="shrink-0"
                            />
                          </div>

                          {setting.enabled && (
                            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/50 pt-2">
                              <span className="text-xs text-muted-foreground">Recordar a las</span>
                              <Input
                                type="time"
                                value={setting.time}
                                onChange={(e) =>
                                  updateHabitReminder(habit.id, true, e.target.value)
                                }
                                className="h-8 w-[9.25rem] shrink-0 px-2.5 font-mono text-xs"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {view === "priorities" && (
          <>
            <DialogHeader className="min-w-0 pr-8 text-left">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setView("menu")}
                  aria-label="Volver a configuración"
                  className="-ml-2 h-8 w-8 shrink-0"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <DialogTitle className="font-display text-xl">Clasificación de hábitos</DialogTitle>
              </div>
              <DialogDescription className="text-left">
                Cambia la prioridad de cada hábito con un toque. Se guarda al instante.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border/70 bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
              {HABIT_PRIORITIES.map((option) => (
                <span key={option.id} className="inline-flex items-center gap-1.5">
                  <span
                    className={cn(
                      "inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] font-bold",
                      option.badgeClass,
                    )}
                  >
                    {option.shortLabel}
                  </span>
                  {option.label}
                </span>
              ))}
            </div>

            {habits.length === 0 ? (
              <div className="rounded-2xl border border-dashed py-8 text-center text-sm text-muted-foreground">
                Aún no tienes hábitos creados.
              </div>
            ) : (
              <div className="min-w-0 space-y-2">
                {habits.map((habit) => {
                  const current = normalizeHabitPriority(habit.priority);
                  return (
                    <div
                      key={habit.id}
                      className="flex min-w-0 items-center justify-between gap-2.5 rounded-xl border border-border bg-card/40 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <HabitIcon
                          name={habit.icon}
                          className="h-4 w-4 shrink-0 text-muted-foreground"
                        />
                        <span className="truncate text-sm font-medium">{habit.name}</span>
                      </div>

                      <div
                        role="radiogroup"
                        aria-label={`Prioridad de ${habit.name}`}
                        className="flex shrink-0 items-center gap-1"
                      >
                        {HABIT_PRIORITIES.map((option) => {
                          const active = current === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              aria-label={option.label}
                              title={option.label}
                              onClick={() => handleChangePriority(habit, option.id)}
                              className={cn(
                                "h-8 w-8 cursor-pointer touch-manipulation rounded-lg border font-mono text-xs font-bold transition-colors",
                                active
                                  ? option.activeClass
                                  : "border-border bg-transparent text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {option.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {view === "appearance" && (
          <>
            <DialogHeader className="min-w-0 pr-8 text-left">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setView("menu")}
                  aria-label="Volver a configuración"
                  className="-ml-2 h-8 w-8 shrink-0"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <DialogTitle className="flex items-center gap-2 font-display text-xl">
                  <Palette className="h-5 w-5 shrink-0 text-progress" />
                  <span>Color principal</span>
                </DialogTitle>
              </div>
              <DialogDescription className="text-left">
                Elige el color neón principal de la app. Se guarda automáticamente en tu sesión.
              </DialogDescription>
            </DialogHeader>

            <div className="grid min-w-0 gap-2.5" role="radiogroup" aria-label="Color neón principal">
              {NEON_THEMES.map((option) => {
                const active = selectedTheme === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => selectTheme(option.id)}
                    className={cn(
                      "flex min-h-[62px] w-full min-w-0 cursor-pointer touch-manipulation items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99]",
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
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}