import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Bell,
  CheckCircle2,
  Clock,
  FolderOpen,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Timer,
  Trash2,
  Vibrate,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { FocusChart } from "@/components/focus/FocusChart";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { playCompletionSound, prepareCompletionSound } from "@/lib/completion-sound";
import {
  ackNativePendingFinishedSessions,
  cancelNativeTimerAlarm,
  getNativeLiveFocusSyncState,
  isFocusAlarmRinging,
  loadFocusAlertSettings,
  openBatteryOptimizationPermissionSettings,
  openExactAlarmPermissionSettings,
  openFullScreenPermissionSettings,
  prepareFocusAlert,
  requestNativeNotificationPermission,
  saveCustomAudioFile,
  saveFocusAlertSettings,
  scheduleNativeTimerAlarm,
  startFocusAlert,
  stopFocusAlert,
  subscribeFocusAlarmRinging,
  subscribeNativeFocusSessionChanged,
  syncNativeFocusAlarmState,
  syncNativeLiveFocusSession,
  type FocusAlertSettings,
  type FocusSoundPreset,
  type NativeLiveFocusSessionSnapshot,
  type NativePendingFinishedSession,
} from "@/lib/focus-alerts";
import {
  focusSessionsQueryOptions,
  useCreateFocusSession,
  useDeleteFocusSession,
} from "@/lib/focus-api";
import {
  FOCUS_PRESETS_MIN,
  formatClock,
  formatDurationLabel,
  getDisplaySeconds,
  getElapsedMs,
  getProgressRatio,
  getRemainingMs,
  loadFocusTimerState,
  saveFocusTimerState,
  type FocusTimerState,
} from "@/lib/focus-timer";
import { localToday } from "@/lib/habit-engine";
import { HabitIcon } from "@/lib/habit-icons";
import { habitsQueryOptions, useToggleCheck } from "@/lib/habits-api";
import { triggerHaptic } from "@/lib/haptics";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/tiempo")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(habitsQueryOptions()),
      context.queryClient.ensureQueryData(focusSessionsQueryOptions()),
    ]),
  head: () => ({
    meta: [
      { title: "Tiempo de enfoque — Balance" },
      {
        name: "description",
        content:
          "Registra sesiones de enfoque con temporizador o cronómetro conectadas a tus hábitos.",
      },
      { property: "og:title", content: "Tiempo de enfoque — Balance" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        property: "og:description",
        content:
          "Registra sesiones de enfoque con temporizador o cronómetro conectadas a tus hábitos.",
      },
    ],
  }),
  pendingComponent: () => (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="h-40 animate-pulse rounded-2xl bg-card" />
    </main>
  ),
  component: TimeView,
});

const RING_SIZE = 220;
const RING_STROKE = 10;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const FREE_HABIT_VALUE = "__free__";
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

export function TimeView() {
  const { data: habits } = useSuspenseQuery(habitsQueryOptions());
  const { data: sessions } = useSuspenseQuery(focusSessionsQueryOptions());
  const { today } = useToday();
  const createSession = useCreateFocusSession();
  const deleteSession = useDeleteFocusSession();
  const toggleCheck = useToggleCheck();

  const [timerState, setTimerState] = useState<FocusTimerState>(() => loadFocusTimerState());
  const [alertSettings, setAlertSettings] = useState<FocusAlertSettings>(() =>
    loadFocusAlertSettings(),
  );
  const [alarmDialogOpen, setAlarmDialogOpen] = useState(false);
  const [isAlarmRinging, setIsAlarmRinging] = useState(() => isFocusAlarmRinging());
  const [alarmContextLabel, setAlarmContextLabel] = useState<string>(
    "Tu temporizador de enfoque ha finalizado.",
  );
  const [scheduledAlarmInfo, setScheduledAlarmInfo] = useState<{
    triggerAtMs: number;
    exact: boolean;
  } | null>(() => {
    const initial = loadFocusTimerState();
    if (initial.mode === "timer" && initial.status === "running" && initial.startedAt !== null) {
      return {
        triggerAtMs: initial.startedAt + Math.max(0, initial.targetMs - initial.accumulatedMs),
        exact: true,
      };
    }
    return null;
  });
  const [nativePermissions, setNativePermissions] = useState({
    notificationsAllowed: true,
    exactAlarmAllowed: true,
    batteryUnrestricted: true,
    fullScreenAllowed: true,
  });
  const [now, setNow] = useState(() => Date.now());
  const [customMinutes, setCustomMinutes] = useState(() =>
    String(Math.max(1, Math.round(loadFocusTimerState().targetMs / 60_000))),
  );
  const [pendingHabitSync, setPendingHabitSync] = useState<{
    habitId: string;
    habitName: string;
    habitIcon: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const completingRef = useRef(false);
  const lastCompletedStartRef = useRef<number | null>(null);
  const lastNativeAppliedAtRef = useRef(0);
  const lastLocalChangeAtRef = useRef(0);
  const skipNextNativePushRef = useRef(false);
  const processedFinishedIdsRef = useRef(new Set<string>());

  const habitsById = useMemo(() => new Map(habits.map((h) => [h.id, h] as const)), [habits]);
  const habitsByIdRef = useRef(habitsById);
  habitsByIdRef.current = habitsById;
  const todayRef = useRef(today);
  todayRef.current = today;
  const alertSettingsRef = useRef(alertSettings);
  alertSettingsRef.current = alertSettings;
  const nativePermissionsRef = useRef(nativePermissions);
  nativePermissionsRef.current = nativePermissions;
  const createSessionMutateRef = useRef(createSession.mutateAsync);
  createSessionMutateRef.current = createSession.mutateAsync;
  const toggleCheckMutateRef = useRef(toggleCheck.mutateAsync);
  toggleCheckMutateRef.current = toggleCheck.mutateAsync;

  const updateTimerState = useCallback(
    (
      updater: FocusTimerState | ((prev: FocusTimerState) => FocusTimerState),
      fromNative = false,
    ) => {
      if (fromNative) {
        skipNextNativePushRef.current = true;
      } else {
        lastLocalChangeAtRef.current = Date.now();
      }
      setTimerState((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        saveFocusTimerState(next);
        return next;
      });
    },
    [],
  );

  const updateAlertSettings = useCallback(
    (updater: FocusAlertSettings | ((prev: FocusAlertSettings) => FocusAlertSettings)) => {
      setAlertSettings((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        saveFocusAlertSettings(next);
        return next;
      });
    },
    [],
  );

  const refreshNativeStatus = useCallback(async () => {
    const status = await syncNativeFocusAlarmState();
    if (status) {
      setNativePermissions({
        notificationsAllowed: status.notificationsAllowed,
        exactAlarmAllowed: status.exactAlarmAllowed,
        batteryUnrestricted: status.batteryUnrestricted,
        fullScreenAllowed: status.fullScreenAllowed,
      });
    }
  }, []);

  const finalizeSession = useCallback(
    async (
      snapshot: FocusTimerState,
      durationSeconds: number,
      shouldRingAlarm: boolean,
      completedAtIso?: string,
    ) => {
      if (completingRef.current) return;
      if (snapshot.startedAt !== null && lastCompletedStartRef.current === snapshot.startedAt) {
        return;
      }
      completingRef.current = true;
      if (snapshot.startedAt !== null) {
        lastCompletedStartRef.current = snapshot.startedAt;
      }

      // Reinicia el estado de inmediato antes de guardar para evitar duplicados.
      const resetState: FocusTimerState = {
        ...snapshot,
        status: "idle",
        accumulatedMs: 0,
        startedAt: null,
      };
      saveFocusTimerState(resetState);
      setTimerState(resetState);
      setScheduledAlarmInfo(null);
      setNow(Date.now());

      const currentHabitsById = habitsByIdRef.current;
      const validHabit = snapshot.habitId
        ? (currentHabitsById.get(snapshot.habitId) ?? null)
        : null;
      const sessionTitle = validHabit?.name || snapshot.label.trim() || "Sesión de enfoque";

      if (shouldRingAlarm && snapshot.mode === "timer") {
        const expectedTriggerAtMs =
          snapshot.startedAt !== null
            ? snapshot.startedAt + Math.max(0, snapshot.targetMs - snapshot.accumulatedMs)
            : Date.now();
        setAlarmContextLabel(`Terminaste: ${sessionTitle}`);
        void startFocusAlert(alertSettingsRef.current, {
          triggerAtMs: expectedTriggerAtMs,
          title: "¡Tiempo completado!",
          body: `${sessionTitle} · Toca «Detener alarma» para silenciar.`,
        });
      } else {
        void cancelNativeTimerAlarm();
        playCompletionSound();
      }

      try {
        const currentToday = todayRef.current;
        const cleanLabel = validHabit ? null : snapshot.label.trim() || null;
        await createSessionMutateRef.current({
          habit_id: validHabit ? validHabit.id : null,
          duration_seconds: Math.max(1, Math.round(durationSeconds)),
          mode: snapshot.mode,
          label: cleanLabel,
          ...(completedAtIso ? { completed_at: completedAtIso } : {}),
        });

        if (validHabit) {
          const alreadyCheckedToday = validHabit.habit_checks.some(
            (c) => c.check_date === currentToday,
          );
          if (alreadyCheckedToday) {
            setPendingHabitSync(null);
          } else if (snapshot.autoCheckHabit) {
            await toggleCheckMutateRef.current({
              habitId: validHabit.id,
              date: currentToday,
              checked: false,
            });
            setPendingHabitSync(null);
          } else {
            setPendingHabitSync({
              habitId: validHabit.id,
              habitName: validHabit.name,
              habitIcon: validHabit.icon,
            });
          }
        }
      } catch {
        // Offline sync handles retries when connection returns
      } finally {
        completingRef.current = false;
      }
    },
    [],
  );

  const applyNativeSyncData = useCallback(
    async (data: {
      session: NativeLiveFocusSessionSnapshot;
      pendingFinished: NativePendingFinishedSession[];
    }) => {
      const unhandledFinished = (data.pendingFinished ?? []).filter(
        (item) => item.id && !processedFinishedIdsRef.current.has(item.id),
      );

      if (unhandledFinished.length > 0) {
        const idsToAck: string[] = [];
        for (const item of unhandledFinished) {
          processedFinishedIdsRef.current.add(item.id);
          idsToAck.push(item.id);
          lastCompletedStartRef.current = null;
          const snapshotForSave: FocusTimerState = {
            mode: item.mode === "stopwatch" ? "stopwatch" : "timer",
            status: "running",
            targetMs: data.session.targetMs || 25 * 60_000,
            accumulatedMs: item.durationSeconds * 1000,
            startedAt: null,
            habitId: item.habitId,
            label: item.label ?? "",
            autoCheckHabit: item.autoCheckHabit,
          };
          await finalizeSession(
            snapshotForSave,
            item.durationSeconds,
            false,
            new Date(item.completedAt).toISOString(),
          );
        }
        await ackNativePendingFinishedSessions(idsToAck);
        return;
      }

      const remote = data.session;
      if (!remote || remote.updatedAt <= lastNativeAppliedAtRef.current) return;
      if (remote.updatedAt <= lastLocalChangeAtRef.current) return;
      lastNativeAppliedAtRef.current = remote.updatedAt;

      const syncedState: FocusTimerState = {
        mode: remote.mode === "stopwatch" ? "stopwatch" : "timer",
        status:
          remote.status === "running" || remote.status === "paused" ? remote.status : "idle",
        targetMs: Math.max(60_000, remote.targetMs || 25 * 60_000),
        accumulatedMs: Math.max(0, remote.accumulatedMs || 0),
        startedAt: remote.startedAt && remote.startedAt > 0 ? remote.startedAt : null,
        habitId: remote.habitId || null,
        label: remote.label || "",
        autoCheckHabit: remote.autoCheckHabit,
      };

      setNow(Date.now());
      updateTimerState(syncedState, true);

      if (syncedState.mode === "timer" && syncedState.status === "running") {
        const triggerAtMs =
          remote.triggerAtMs > 0
            ? remote.triggerAtMs
            : (syncedState.startedAt ?? Date.now()) +
              Math.max(0, syncedState.targetMs - syncedState.accumulatedMs);
        setScheduledAlarmInfo({
          triggerAtMs,
          exact: nativePermissionsRef.current.exactAlarmAllowed,
        });
      } else {
        setScheduledAlarmInfo(null);
      }
    },
    [finalizeSession, updateTimerState],
  );

  const reconcileNativeFocusState = useCallback(async () => {
    const data = await getNativeLiveFocusSyncState();
    if (data) {
      await applyNativeSyncData(data);
    }
  }, [applyNativeSyncData]);

  useEffect(() => {
    const unsubRinging = subscribeFocusAlarmRinging(setIsAlarmRinging);
    const unsubFocus = subscribeNativeFocusSessionChanged((data) => {
      void applyNativeSyncData(data);
    });
    void refreshNativeStatus();
    void reconcileNativeFocusState();

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshNativeStatus();
        void reconcileNativeFocusState();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    const appListenerPromise = Capacitor.isNativePlatform()
      ? App.addListener("appStateChange", ({ isActive }) => {
          if (isActive) {
            void refreshNativeStatus();
            void reconcileNativeFocusState();
          }
        })
      : null;

    return () => {
      unsubRinging();
      unsubFocus();
      document.removeEventListener("visibilitychange", onVisible);
      if (appListenerPromise) {
        void appListenerPromise.then((handle) => handle.remove());
      }
    };
  }, [applyNativeSyncData, reconcileNativeFocusState, refreshNativeStatus]);

  // Sync JS FocusTimerState -> Native ongoing notification + lock screen controls
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    if (skipNextNativePushRef.current) {
      skipNextNativePushRef.current = false;
      return;
    }

    const linkedHabit = timerState.habitId ? habitsById.get(timerState.habitId) : undefined;
    const displayTitle = linkedHabit?.name || timerState.label.trim() || "Sesión libre";
    const triggerAtMs =
      timerState.mode === "timer" &&
      timerState.status === "running" &&
      timerState.startedAt !== null
        ? timerState.startedAt + Math.max(0, timerState.targetMs - timerState.accumulatedMs)
        : 0;

    void syncNativeLiveFocusSession({
      mode: timerState.mode,
      status: timerState.status,
      targetMs: timerState.targetMs,
      accumulatedMs: timerState.accumulatedMs,
      startedAt: timerState.startedAt,
      habitId: timerState.habitId,
      displayTitle,
      label: timerState.label,
      autoCheckHabit: timerState.autoCheckHabit,
      triggerAtMs,
      settings: alertSettings,
      alarmTitle: "¡Tiempo completado!",
      alarmBody: `${displayTitle} · Toca «Detener alarma» para silenciar.`,
    });
  }, [
    timerState.mode,
    timerState.status,
    timerState.targetMs,
    timerState.accumulatedMs,
    timerState.startedAt,
    timerState.habitId,
    timerState.label,
    timerState.autoCheckHabit,
    habitsById,
    alertSettings,
  ]);

  useEffect(() => {
    if (timerState.status !== "running") return;
    const checkTick = () => {
      const currentNow = Date.now();
      setNow(currentNow);
      if (timerState.mode === "timer" && getRemainingMs(timerState, currentNow) <= 0) {
        const targetSec = Math.max(1, Math.round(timerState.targetMs / 1000));
        void finalizeSession(timerState, targetSec, true);
      }
    };
    checkTick();
    const interval = window.setInterval(checkTick, 250);
    const onVisible = () => {
      if (document.visibilityState === "visible") checkTick();
    };
    document.addEventListener("visibilitychange", onVisible);
    const appListenerPromise = Capacitor.isNativePlatform()
      ? App.addListener("appStateChange", ({ isActive }) => {
          if (isActive) checkTick();
        })
      : null;

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      if (appListenerPromise) {
        void appListenerPromise.then((handle) => handle.remove());
      }
    };
  }, [
    finalizeSession,
    timerState.status,
    timerState.mode,
    timerState.targetMs,
    timerState.accumulatedMs,
    timerState.startedAt,
    timerState.habitId,
    timerState.label,
    timerState.autoCheckHabit,
  ]);

  const elapsedMs = getElapsedMs(timerState, now);
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const displaySeconds = getDisplaySeconds(timerState, now);
  const progressRatio = getProgressRatio(timerState, now);
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progressRatio);
  const isBusy = timerState.status !== "idle";
  const selectedHabit = timerState.habitId ? (habitsById.get(timerState.habitId) ?? null) : null;

  const missingAnyNativePermission =
    Capacitor.isNativePlatform() &&
    (!nativePermissions.notificationsAllowed ||
      !nativePermissions.exactAlarmAllowed ||
      !nativePermissions.batteryUnrestricted ||
      !nativePermissions.fullScreenAllowed);

  const alarmSummary = useMemo(() => {
    const soundLabel =
      alertSettings.sound === "native"
        ? "Alarma del celular"
        : alertSettings.sound === "custom"
          ? alertSettings.customSoundName || "Audio del celular"
          : "Sin sonido";
    return alertSettings.vibrate ? `${soundLabel} · Vibrar` : soundLabel;
  }, [alertSettings]);

  const startOrResume = () => {
    const isNewFocus = timerState.status === "idle";
    triggerHaptic(isNewFocus ? [20, 45, 32] : 16);
    prepareFocusAlert();
    prepareCompletionSound();
    setPendingHabitSync(null);
    lastCompletedStartRef.current = null;

    if (Capacitor.isNativePlatform() && !nativePermissions.notificationsAllowed) {
      void requestNativeNotificationPermission().then(() => refreshNativeStatus());
    }

    const currentNow = Date.now();
    setNow(currentNow);
    if (timerState.mode === "timer") {
      const remainingMs = Math.max(0, timerState.targetMs - timerState.accumulatedMs);
      const triggerAtMs = currentNow + remainingMs;
      const titleLabel = selectedHabit?.name || timerState.label.trim() || "Sesión de enfoque";
      void scheduleNativeTimerAlarm(alertSettings, triggerAtMs, {
        title: "¡Tiempo completado!",
        body: `${titleLabel} · Toca «Detener alarma» para silenciar.`,
      }).then((res) => {
        if (res.scheduled) {
          setScheduledAlarmInfo({ triggerAtMs, exact: Boolean(res.exact) });
        } else {
          setScheduledAlarmInfo(null);
        }
      });
    } else {
      setScheduledAlarmInfo(null);
      void cancelNativeTimerAlarm();
    }
    updateTimerState((prev) => ({
      ...prev,
      status: "running",
      startedAt: currentNow,
    }));
  };

  const pause = () => {
    const currentNow = Date.now();
    setNow(currentNow);
    setScheduledAlarmInfo(null);
    void cancelNativeTimerAlarm();
    updateTimerState((prev) => ({
      ...prev,
      status: "paused",
      accumulatedMs: getElapsedMs(prev, currentNow),
      startedAt: null,
    }));
  };

  const reset = () => {
    setNow(Date.now());
    setScheduledAlarmInfo(null);
    void cancelNativeTimerAlarm();
    updateTimerState((prev) => ({
      ...prev,
      status: "idle",
      accumulatedMs: 0,
      startedAt: null,
    }));
  };

  const finishManually = () => {
    prepareCompletionSound();
    const currentNow = Date.now();
    const currentElapsedSec = Math.floor(getElapsedMs(timerState, currentNow) / 1000);
    if (currentElapsedSec < 10) return;
    setScheduledAlarmInfo(null);
    void finalizeSession(timerState, currentElapsedSec, false);
  };

  const switchMode = (mode: "timer" | "stopwatch") => {
    if (isBusy) return;
    setPendingHabitSync(null);
    setScheduledAlarmInfo(null);
    void cancelNativeTimerAlarm();
    if (mode === "stopwatch" && isAlarmRinging) {
      void stopFocusAlert();
    }
    updateTimerState((prev) => ({
      ...prev,
      mode,
      status: "idle",
      accumulatedMs: 0,
      startedAt: null,
    }));
  };

  const applyMinutes = (minutes: number) => {
    if (isBusy) return;
    const clamped = Math.min(180, Math.max(1, Math.round(minutes)));
    setCustomMinutes(String(clamped));
    updateTimerState((prev) => ({
      ...prev,
      targetMs: clamped * 60_000,
      accumulatedMs: 0,
      startedAt: null,
    }));
  };

  const confirmHabitSync = async () => {
    if (!pendingHabitSync) return;
    prepareCompletionSound();
    triggerHaptic(22);
    try {
      await toggleCheck.mutateAsync({
        habitId: pendingHabitSync.habitId,
        date: today,
        checked: false,
      });
      playCompletionSound();
      setPendingHabitSync(null);
    } catch {
      // Offline sync handles retries
    }
  };

  const handlePickAudioFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_AUDIO_BYTES) return;
    try {
      await saveCustomAudioFile(file);
      const next: FocusAlertSettings = {
        ...alertSettings,
        sound: "custom",
        customSoundName: file.name,
      };
      updateAlertSettings(next);
    } catch {
      // Ignore file storage errors
    }
  };

  const handleToggleTestAlarm = () => {
    if (isAlarmRinging) {
      void stopFocusAlert();
      return;
    }
    if (alertSettings.sound === "none" && !alertSettings.vibrate) return;
    prepareFocusAlert();
    setAlarmContextLabel("Prueba de alarma de temporizador");
    void startFocusAlert(alertSettings, {
      isTest: true,
      title: "Prueba de alarma — Balance",
      body: "Así sonará cuando termine tu temporizador. Toca «Detener alarma».",
    });
  };

  const todaySessions = useMemo(
    () => sessions.filter((s) => localToday(new Date(s.completed_at)) === today),
    [sessions, today],
  );

  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 pt-5 sm:px-6 sm:pt-7">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight sm:text-2xl">
          <Timer className="h-5 w-5 shrink-0 text-midpoint sm:h-6 sm:w-6" />
          <span className="truncate">Tiempo de enfoque</span>
        </h1>
        <p className="text-xs text-muted-foreground sm:text-sm">
          {selectedHabit ? (
            <span className="inline-flex items-center gap-1.5 text-foreground">
              <HabitIcon name={selectedHabit.icon} className="h-4 w-4 text-progress" />
              Vinculado a <strong>{selectedHabit.name}</strong>
            </span>
          ) : (
            "Sesión libre de concentración"
          )}
        </p>
      </div>

      {Capacitor.isNativePlatform() && !nativePermissions.notificationsAllowed && (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-midpoint/40 bg-card/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-midpoint" />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Activa las notificaciones para ver tu tiempo corriendo en vivo y controlar la sesión
              desde la barra superior o la pantalla de bloqueo.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              void requestNativeNotificationPermission().then(() => refreshNativeStatus())
            }
            className="h-8 shrink-0 text-xs"
          >
            Permitir notificaciones
          </Button>
        </div>
      )}

      {/* Timer Card */}
      <section className="mt-4 rounded-3xl border bg-card p-5 shadow-card sm:p-8">
        {/* Mode Switcher */}
        <div className="mx-auto flex max-w-xs rounded-xl border bg-muted/60 p-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => switchMode("timer")}
            className={cn(
              "flex flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors sm:text-sm",
              timerState.mode === "timer"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
              isBusy && "cursor-not-allowed opacity-60",
            )}
          >
            <Timer className="h-3.5 w-3.5" />
            Temporizador
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => switchMode("stopwatch")}
            className={cn(
              "flex flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors sm:text-sm",
              timerState.mode === "stopwatch"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
              isBusy && "cursor-not-allowed opacity-60",
            )}
          >
            <Clock className="h-3.5 w-3.5" />
            Cronómetro
          </button>
        </div>

        {/* Presets (only in idle timer mode) */}
        {timerState.mode === "timer" && !isBusy && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {FOCUS_PRESETS_MIN.map((min) => {
              const active = Math.round(timerState.targetMs / 60_000) === min;
              return (
                <button
                  key={min}
                  type="button"
                  onClick={() => applyMinutes(min)}
                  className={cn(
                    "touch-manipulation rounded-full border px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors",
                    active
                      ? "border-progress/50 bg-progress/15 text-progress"
                      : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {min} min
                </button>
              );
            })}
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={180}
                aria-label="Minutos personalizados"
                value={customMinutes}
                onChange={(e) => {
                  setCustomMinutes(e.target.value);
                  const parsed = Number(e.target.value);
                  if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 180) {
                    updateTimerState((prev) => ({
                      ...prev,
                      targetMs: Math.round(parsed) * 60_000,
                      accumulatedMs: 0,
                      startedAt: null,
                    }));
                  }
                }}
                onBlur={() => applyMinutes(Number(customMinutes) || 25)}
                className="h-8 w-16 text-center font-mono text-xs"
              />
              <span className="text-xs text-muted-foreground">min</span>
            </div>
          </div>
        )}

        {/* Progress Ring & Digital Readout */}
        <div className="my-7 flex flex-col items-center justify-center">
          <div className="relative flex items-center justify-center">
            <svg
              width={RING_SIZE}
              height={RING_SIZE}
              viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
              className="-rotate-90"
              aria-hidden="true"
            >
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke="var(--border)"
                strokeWidth={RING_STROKE}
              />
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke={timerState.mode === "timer" ? "var(--progress)" : "var(--midpoint)"}
                strokeWidth={RING_STROKE}
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-300 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
                {formatClock(displaySeconds)}
              </span>
              <span className="mt-1.5 text-xs font-medium text-muted-foreground">
                {timerState.status === "running"
                  ? timerState.mode === "timer"
                    ? "Enfoque activo"
                    : "Contando tiempo"
                  : timerState.status === "paused"
                    ? "En pausa"
                    : timerState.mode === "timer"
                      ? `Meta: ${Math.round(timerState.targetMs / 60_000)} min`
                      : "Cuenta progresiva"}
              </span>
            </div>
          </div>

          {/* Main Action Buttons */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {timerState.status !== "running" ? (
              <Button
                type="button"
                variant="hero"
                size="lg"
                onClick={startOrResume}
                className="min-w-40"
              >
                <Play className="h-4 w-4" />
                {timerState.status === "paused" ? "Reanudar" : "Iniciar enfoque"}
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={pause}
                className="min-w-36"
              >
                <Pause className="h-4 w-4" />
                Pausar
              </Button>
            )}

            {isBusy && (timerState.mode === "stopwatch" || elapsedSeconds >= 60) && (
              <Button
                type="button"
                variant="progress"
                size="lg"
                disabled={createSession.isPending || elapsedSeconds < 10}
                onClick={finishManually}
              >
                <Square className="h-4 w-4" />
                Terminar y guardar
              </Button>
            )}

            {isBusy && (
              <Button type="button" variant="ghost" size="lg" onClick={reset}>
                <RotateCcw className="h-4 w-4" />
                Reiniciar
              </Button>
            )}
          </div>

          {timerState.mode === "timer" && timerState.status === "running" && scheduledAlarmInfo && (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-progress/30 bg-progress/10 px-3 py-1 font-mono text-[11px] font-medium text-progress">
              <Bell className="h-3 w-3" />
              {scheduledAlarmInfo.exact ? "Alarma exacta" : "Alarma programada"} ·{" "}
              {new Date(scheduledAlarmInfo.triggerAtMs).toLocaleTimeString("es-MX", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          )}
        </div>

        {/* Habit Link & Optional Label */}
        <div className="mx-auto max-w-xl space-y-4 border-t pt-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="focus-habit">Vincular a un hábito</Label>
              <Select
                disabled={isBusy}
                value={timerState.habitId ?? FREE_HABIT_VALUE}
                onValueChange={(value) => {
                  updateTimerState((prev) => ({
                    ...prev,
                    habitId: value === FREE_HABIT_VALUE ? null : value,
                  }));
                }}
              >
                <SelectTrigger id="focus-habit">
                  <SelectValue placeholder="Sesión libre" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={FREE_HABIT_VALUE}>
                    <span className="inline-flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-midpoint" />
                      Sesión libre
                    </span>
                  </SelectItem>
                  {habits.map((habit) => (
                    <SelectItem key={habit.id} value={habit.id}>
                      <span className="inline-flex items-center gap-2">
                        <HabitIcon name={habit.icon} className="h-4 w-4 text-progress" />
                        <span className="truncate">{habit.name}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="focus-label">Etiqueta (si es sesión libre)</Label>
              <Input
                id="focus-label"
                disabled={isBusy || Boolean(timerState.habitId)}
                maxLength={60}
                placeholder={
                  selectedHabit ? selectedHabit.name : "Ej. Lectura, estudio, proyecto..."
                }
                value={selectedHabit ? selectedHabit.name : timerState.label}
                onChange={(e) => {
                  const value = e.target.value;
                  updateTimerState((prev) => ({ ...prev, label: value }));
                }}
              />
            </div>
          </div>

          {selectedHabit && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/40 px-3.5 py-2.5">
              <Label
                htmlFor="auto-check-habit"
                className="cursor-pointer text-xs leading-snug sm:text-sm"
              >
                Marcar automáticamente <strong>«{selectedHabit.name}»</strong> hoy al terminar
              </Label>
              <Switch
                id="auto-check-habit"
                checked={timerState.autoCheckHabit}
                onCheckedChange={(checked) =>
                  updateTimerState((prev) => ({ ...prev, autoCheckHabit: checked }))
                }
              />
            </div>
          )}

          {/* Compact Alarm Button (ONLY in Temporizador mode) */}
          {timerState.mode === "timer" && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setAlarmDialogOpen(true)}
              className="w-full min-w-0 justify-between gap-3 overflow-hidden rounded-xl px-3.5 py-2.5"
            >
              <span className="inline-flex shrink-0 items-center gap-2 text-xs font-semibold sm:text-sm">
                <Bell className="h-4 w-4 text-midpoint" />
                Configurar alarma
                {missingAnyNativePermission && (
                  <span
                    className="inline-block h-2 w-2 rounded-full bg-midpoint"
                    aria-label="Faltan permisos de alarma"
                  />
                )}
              </span>
              <span className="min-w-0 flex-1 truncate text-right text-xs font-normal text-muted-foreground">
                {alarmSummary}
              </span>
            </Button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={handlePickAudioFile}
            className="hidden"
          />
        </div>

        {/* Manual Habit Synergy Banner (only when autoCheckHabit is off) */}
        {pendingHabitSync && (
          <div className="mt-5 flex flex-col items-start justify-between gap-3 rounded-2xl border border-progress/40 bg-progress/10 p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-progress/40 bg-background/80 text-progress">
                <HabitIcon name={pendingHabitSync.habitIcon} className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-foreground">
                  ¿Marcar hoy «{pendingHabitSync.habitName}»?
                </p>
                <p className="text-xs text-muted-foreground">
                  Completaste tu sesión vinculada. Inclina la balanza de hoy ahora mismo.
                </p>
              </div>
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              <Button
                type="button"
                variant="progress-done"
                size="sm"
                disabled={toggleCheck.isPending}
                onClick={confirmHabitSync}
                className="flex-1 sm:flex-initial"
              >
                <CheckCircle2 className="h-4 w-4" />
                Marcar hoy
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPendingHabitSync(null)}
              >
                Luego
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* Focus Progress Chart: Hoy / Semana / Mes / Año */}
      <FocusChart sessions={sessions} habits={habits} today={today} />

      {/* Today's Sessions List */}
      <section className="mt-6 rounded-2xl border bg-card p-5 shadow-card">
        <h2 className="text-base font-bold">Sesiones de hoy</h2>
        {todaySessions.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Aún no registras sesiones de enfoque hoy. Inicia el temporizador o cronómetro arriba
            para sumar tu primera sesión.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border/70">
            {todaySessions.map((session) => {
              const linkedHabit = session.habit_id ? habitsById.get(session.habit_id) : undefined;
              const title = linkedHabit?.name || session.label || "Sesión libre";
              const timeStr = new Date(session.completed_at).toLocaleTimeString("es-MX", {
                hour: "2-digit",
                minute: "2-digit",
              });
              return (
                <li
                  key={session.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-muted/50 text-progress">
                      {linkedHabit ? (
                        <HabitIcon name={linkedHabit.icon} className="h-4 w-4" />
                      ) : (
                        <Sparkles className="h-4 w-4 text-midpoint" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{title}</p>
                      <p className="text-xs text-muted-foreground">
                        {timeStr} · {session.mode === "timer" ? "Temporizador" : "Cronómetro"}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-full border border-progress/30 bg-progress/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-progress">
                      {formatDurationLabel(session.duration_seconds)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Eliminar sesión"
                      disabled={deleteSession.isPending}
                      onClick={() => deleteSession.mutate(session.id)}
                      className="h-8 w-8 text-muted-foreground hover:text-regress"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Alarm Settings Modal */}
      <Dialog open={alarmDialogOpen} onOpenChange={setAlarmDialogOpen}>
        <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-md overflow-x-hidden overflow-y-auto rounded-2xl">
          <DialogHeader className="min-w-0 pr-6 text-left">
            <DialogTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4 shrink-0 text-midpoint" />
              Configurar alarma
            </DialogTitle>
            <DialogDescription>
              Elige cómo quieres recibir el aviso cuando termine tu temporizador.
            </DialogDescription>
          </DialogHeader>

          <div className="min-w-0 w-full space-y-4 py-1">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="focus-sound" className="text-xs text-muted-foreground">
                Sonido de alarma
              </Label>
              <Select
                value={alertSettings.sound}
                onValueChange={(value) => {
                  const nextSound = value as FocusSoundPreset;
                  if (isAlarmRinging) {
                    void stopFocusAlert();
                  }
                  updateAlertSettings((prev) => ({ ...prev, sound: nextSound }));
                  if (nextSound === "custom" && !alertSettings.customSoundName) {
                    fileInputRef.current?.click();
                  }
                }}
              >
                <SelectTrigger id="focus-sound" className="w-full min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="native">Alarma del celular</SelectItem>
                  <SelectItem value="custom">Audio del celular</SelectItem>
                  <SelectItem value="none">Sin sonido</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {alertSettings.sound === "custom" && (
              <div className="flex min-w-0 w-full items-center justify-between gap-2 overflow-hidden rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {alertSettings.customSoundName
                    ? `Archivo: ${alertSettings.customSoundName}`
                    : "Ningún archivo elegido"}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-7 shrink-0 px-2.5 text-xs"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Elegir
                </Button>
              </div>
            )}

            <div className="flex min-w-0 w-full items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 px-3.5 py-2.5">
              <Label
                htmlFor="focus-vibrate"
                className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm font-medium"
              >
                <Vibrate className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate">Vibrar al terminar</span>
              </Label>
              <Switch
                id="focus-vibrate"
                checked={alertSettings.vibrate}
                onCheckedChange={(checked) =>
                  updateAlertSettings((prev) => ({ ...prev, vibrate: checked }))
                }
              />
            </div>

            {missingAnyNativePermission && (
              <div className="min-w-0 w-full rounded-xl border border-midpoint/40 bg-midpoint/10 px-3.5 py-3">
                <div className="flex items-start gap-1.5 text-xs font-semibold text-foreground">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-midpoint" />
                  <span>Activa estos permisos para sonar con pantalla bloqueada</span>
                </div>
                <div className="mt-2 space-y-2">
                  {!nativePermissions.notificationsAllowed && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 flex-1 text-muted-foreground">Notificaciones</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void requestNativeNotificationPermission().then(() =>
                            refreshNativeStatus(),
                          )
                        }
                        className="h-7 shrink-0 px-2.5 text-[11px]"
                      >
                        Permitir
                      </Button>
                    </div>
                  )}
                  {!nativePermissions.exactAlarmAllowed && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 flex-1 text-muted-foreground">Alarmas exactas</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void openExactAlarmPermissionSettings()}
                        className="h-7 shrink-0 px-2.5 text-[11px]"
                      >
                        Activar
                      </Button>
                    </div>
                  )}
                  {!nativePermissions.batteryUnrestricted && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 flex-1 text-muted-foreground">
                        Segundo plano sin restricciones
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void openBatteryOptimizationPermissionSettings()}
                        className="h-7 shrink-0 px-2.5 text-[11px]"
                      >
                        Activar
                      </Button>
                    </div>
                  )}
                  {!nativePermissions.fullScreenAllowed && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 flex-1 text-muted-foreground">
                        Mostrar en pantalla bloqueada
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void openFullScreenPermissionSettings()}
                        className="h-7 shrink-0 px-2.5 text-[11px]"
                      >
                        Activar
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="min-w-0 flex-row flex-wrap items-center justify-between gap-2 pt-1 sm:justify-between">
            <Button
              type="button"
              variant={isAlarmRinging ? "regress" : "outline"}
              size="sm"
              disabled={alertSettings.sound === "none" && !alertSettings.vibrate}
              onClick={handleToggleTestAlarm}
            >
              {isAlarmRinging ? (
                <>
                  <VolumeX className="h-4 w-4" />
                  Detener
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" />
                  Probar
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="hero"
              size="sm"
              onClick={() => setAlarmDialogOpen(false)}
            >
              Listo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Stoppable Alarm Dialog */}
      <Dialog
        open={isAlarmRinging && !alarmDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            void stopFocusAlert();
          }
        }}
      >
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-2xl">
          <DialogHeader className="items-center text-center">
            <div className="mb-2 flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl border border-regress/40 bg-regress/15 text-regress">
              <Bell className="h-7 w-7" />
            </div>
            <DialogTitle>¡Alarma sonando!</DialogTitle>
            <DialogDescription className="text-center">{alarmContextLabel}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 sm:justify-center">
            <Button
              type="button"
              variant="destructive"
              size="xl"
              onClick={() => void stopFocusAlert()}
              className="w-full"
            >
              <VolumeX className="h-5 w-5" />
              Detener alarma
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}