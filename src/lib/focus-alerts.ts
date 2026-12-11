import { Capacitor, registerPlugin } from "@capacitor/core";

export type FocusSoundPreset = "native" | "chime" | "bell" | "digital" | "custom" | "none";

export interface FocusAlertSettings {
  sound: FocusSoundPreset;
  vibrate: boolean;
  customSoundName: string | null;
}

export interface FocusAlarmStatus {
  ringing: boolean;
  activeTriggerAtMs: number;
  stoppedTriggerAtMs: number;
  exactAlarmAllowed: boolean;
  batteryUnrestricted: boolean;
  fullScreenAllowed: boolean;
  hasNativeCustomAudio: boolean;
  notificationsAllowed: boolean;
}

interface FocusAlarmNativePlugin {
  scheduleAlarm(options: {
    triggerAtMs: number;
    sound: FocusSoundPreset;
    vibrate: boolean;
    title: string;
    body: string;
  }): Promise<{ scheduled: boolean; exact?: boolean; triggerAtMs?: number }>;
  cancelScheduledAlarm(): Promise<{ canceled: boolean }>;
  startAlarm(options: {
    triggerAtMs: number;
    sound: FocusSoundPreset;
    vibrate: boolean;
    title: string;
    body: string;
    isTest?: boolean;
  }): Promise<{ ringing: boolean; alreadyHandled?: boolean; alreadyRinging?: boolean }>;
  stopAlarm(): Promise<{ ringing: boolean }>;
  getAlarmState(): Promise<FocusAlarmStatus>;
  saveCustomAudio(options: { base64: string }): Promise<{ saved: boolean; size: number }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  openExactAlarmSettings(): Promise<{ opened: boolean }>;
  openBatteryOptimizationSettings(): Promise<{ opened: boolean }>;
  openFullScreenIntentSettings(): Promise<{ opened: boolean }>;
  addListener(
    eventName: "alarmStateChanged",
    listenerFunc: (data: {
      ringing: boolean;
      activeTriggerAtMs: number;
      stoppedTriggerAtMs: number;
    }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const FocusAlarm = registerPlugin<FocusAlarmNativePlugin>("FocusAlarm");

const ALERT_SETTINGS_KEY = "balance:focus-alerts:v1";
const IDB_NAME = "balance-focus-audio";
const IDB_STORE = "files";
const IDB_KEY = "ringtone";
const AUTO_STOP_MS = 120_000;

let audioCtx: AudioContext | null = null;
let activeCustomAudio: HTMLAudioElement | null = null;
let activeCustomObjectUrl: string | null = null;
let webLoopIntervalId: number | null = null;
let webVibrateIntervalId: number | null = null;
let safetyTimeoutId: number | null = null;
let currentRinging = false;
let nativeListenerAttached = false;

const ringingListeners = new Set<(ringing: boolean) => void>();

interface StoredAudioRecord {
  buffer: ArrayBuffer;
  type: string;
  name: string;
}

function setRingingState(next: boolean): void {
  if (currentRinging === next) return;
  currentRinging = next;
  ringingListeners.forEach((listener) => listener(next));
}

function ensureNativeAlarmListener(): void {
  if (nativeListenerAttached || !Capacitor.isNativePlatform()) return;
  nativeListenerAttached = true;
  void FocusAlarm.addListener("alarmStateChanged", ({ ringing }) => {
    if (!ringing) {
      stopWebAudioAndTimers();
    }
    setRingingState(Boolean(ringing));
  }).catch(() => {
    nativeListenerAttached = false;
  });
}

export function subscribeFocusAlarmRinging(listener: (ringing: boolean) => void): () => void {
  ensureNativeAlarmListener();
  ringingListeners.add(listener);
  listener(currentRinging);
  return () => {
    ringingListeners.delete(listener);
  };
}

export function isFocusAlarmRinging(): boolean {
  return currentRinging;
}

export function loadFocusAlertSettings(): FocusAlertSettings {
  if (typeof window === "undefined") {
    return { sound: "native", vibrate: true, customSoundName: null };
  }
  try {
    const raw = window.localStorage.getItem(ALERT_SETTINGS_KEY);
    if (!raw) return { sound: "native", vibrate: true, customSoundName: null };
    const parsed = JSON.parse(raw) as Partial<FocusAlertSettings>;
    const validSound: FocusSoundPreset =
      parsed.sound === "native" ||
      parsed.sound === "chime" ||
      parsed.sound === "bell" ||
      parsed.sound === "digital" ||
      parsed.sound === "custom" ||
      parsed.sound === "none"
        ? parsed.sound
        : "native";
    return {
      sound: validSound,
      vibrate: typeof parsed.vibrate === "boolean" ? parsed.vibrate : true,
      customSoundName: typeof parsed.customSoundName === "string" ? parsed.customSoundName : null,
    };
  } catch {
    return { sound: "native", vibrate: true, customSoundName: null };
  }
}

export function saveFocusAlertSettings(settings: FocusAlertSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ALERT_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioCtx?.state === "closed") audioCtx = null;
  if (audioCtx) return audioCtx;
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    audioCtx = new Ctor();
    return audioCtx;
  } catch {
    return null;
  }
}

export function prepareFocusAlert(): void {
  ensureNativeAlarmListener();
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function blobToBase64DataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function saveCustomAudioFile(file: File): Promise<void> {
  const buffer = await file.arrayBuffer();
  const db = await openAudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    const store = tx.objectStore(IDB_STORE);
    const record: StoredAudioRecord = {
      buffer,
      type: file.type || "audio/mpeg",
      name: file.name,
    };
    store.put(record, IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();

  if (Capacitor.isNativePlatform()) {
    try {
      const dataUrl = await blobToBase64DataUrl(file);
      await FocusAlarm.saveCustomAudio({ base64: dataUrl });
    } catch {
      // IndexedDB playback remains as fallback
    }
  }
}

async function loadCustomAudioFile(): Promise<StoredAudioRecord | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  try {
    const db = await openAudioDb();
    const record = await new Promise<StoredAudioRecord | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as StoredAudioRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

async function ensureNativeCustomAudioSynced(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const status = await FocusAlarm.getAlarmState();
    if (status.hasNativeCustomAudio) return true;
    const record = await loadCustomAudioFile();
    if (!record) return false;
    const blob = new Blob([record.buffer], { type: record.type });
    const dataUrl = await blobToBase64DataUrl(blob);
    await FocusAlarm.saveCustomAudio({ base64: dataUrl });
    return true;
  } catch {
    return false;
  }
}

async function playTonePreset(preset: "native" | "chime" | "bell" | "digital"): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    await ctx.resume().catch(() => {});
  }
  if (ctx.state !== "running") return;

  const now = ctx.currentTime;

  if (preset === "native") {
    [0, 0.22, 0.44].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + offset;
      osc.type = "triangle";
      osc.frequency.setValueAtTime(932.33, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.28, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.17);
    });
    return;
  }

  if (preset === "chime") {
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + i * 0.11;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.28, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.58);
    });
    return;
  }

  if (preset === "bell") {
    [659.25, 987.77].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + i * 0.08;
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.35, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.0);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.05);
    });
    return;
  }

  // digital
  [0, 0.24, 0.48].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = now + offset;
    osc.type = "square";
    osc.frequency.setValueAtTime(880, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.16, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.18);
  });
}

function stopWebAudioAndTimers(): void {
  if (webLoopIntervalId !== null) {
    window.clearInterval(webLoopIntervalId);
    webLoopIntervalId = null;
  }
  if (webVibrateIntervalId !== null) {
    window.clearInterval(webVibrateIntervalId);
    webVibrateIntervalId = null;
  }
  if (safetyTimeoutId !== null) {
    window.clearTimeout(safetyTimeoutId);
    safetyTimeoutId = null;
  }
  if (activeCustomAudio) {
    activeCustomAudio.pause();
    activeCustomAudio.currentTime = 0;
    activeCustomAudio.src = "";
    activeCustomAudio = null;
  }
  if (activeCustomObjectUrl) {
    URL.revokeObjectURL(activeCustomObjectUrl);
    activeCustomObjectUrl = null;
  }
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore vibration stop failure
    }
  }
}

export async function stopFocusAlert(): Promise<void> {
  stopWebAudioAndTimers();
  setRingingState(false);
  if (Capacitor.isNativePlatform()) {
    try {
      await FocusAlarm.stopAlarm();
    } catch {
      // Ignore native stop failure
    }
  }
}

export async function scheduleNativeTimerAlarm(
  settings: FocusAlertSettings,
  triggerAtMs: number,
  options?: { title?: string; body?: string },
): Promise<{ scheduled: boolean; exact?: boolean; triggerAtMs?: number }> {
  if (!Capacitor.isNativePlatform()) return { scheduled: false };
  if (settings.sound === "none" && !settings.vibrate) {
    await cancelNativeTimerAlarm();
    return { scheduled: false };
  }
  if (settings.sound === "custom") {
    await ensureNativeCustomAudioSynced();
  }
  try {
    return await FocusAlarm.scheduleAlarm({
      triggerAtMs,
      sound: settings.sound,
      vibrate: settings.vibrate,
      title: options?.title ?? "¡Tiempo completado!",
      body: options?.body ?? "Tu sesión de enfoque terminó. Toca para detener la alarma.",
    });
  } catch {
    return { scheduled: false };
  }
}

export async function cancelNativeTimerAlarm(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await FocusAlarm.cancelScheduledAlarm();
  } catch {
    // Ignore cancel errors
  }
}

export async function syncNativeFocusAlarmState(): Promise<FocusAlarmStatus | null> {
  ensureNativeAlarmListener();
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const status = await FocusAlarm.getAlarmState();
    setRingingState(Boolean(status.ringing));
    return status;
  } catch {
    return null;
  }
}

export async function requestNativeNotificationPermission(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await FocusAlarm.requestNotificationPermission();
  } catch {
    // Ignore errors
  }
}

export async function openExactAlarmPermissionSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await FocusAlarm.openExactAlarmSettings();
  } catch {
    // Ignore errors
  }
}

export async function openBatteryOptimizationPermissionSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await FocusAlarm.openBatteryOptimizationSettings();
  } catch {
    // Ignore errors
  }
}

export async function openFullScreenPermissionSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await FocusAlarm.openFullScreenIntentSettings();
  } catch {
    // Ignore errors
  }
}

export async function startFocusAlert(
  settings: FocusAlertSettings,
  options?: {
    triggerAtMs?: number;
    title?: string;
    body?: string;
    isTest?: boolean;
  },
): Promise<boolean> {
  if (settings.sound === "none" && !settings.vibrate) return false;

  ensureNativeAlarmListener();
  stopWebAudioAndTimers();

  const triggerAtMs = options?.triggerAtMs ?? 0;
  const title = options?.title ?? "¡Tiempo completado!";
  const body = options?.body ?? "Toca «Detener alarma» para silenciar.";
  const isTest = Boolean(options?.isTest);

  if (Capacitor.isNativePlatform()) {
    if (settings.sound === "custom") {
      await ensureNativeCustomAudioSynced();
    }

    try {
      const res = await FocusAlarm.startAlarm({
        triggerAtMs,
        sound: settings.sound,
        vibrate: settings.vibrate,
        title,
        body,
        isTest,
      });

      if (!res.ringing) {
        setRingingState(false);
        return false;
      }

      setRingingState(true);
      safetyTimeoutId = window.setTimeout(() => {
        void stopFocusAlert();
      }, AUTO_STOP_MS);

      return true;
    } catch {
      // Fallback to web alert if native bridge call fails
    }
  }

  // Web / browser fallback: loop sound & vibration until stopped
  if (
    settings.vibrate &&
    typeof navigator !== "undefined" &&
    typeof navigator.vibrate === "function"
  ) {
    try {
      navigator.vibrate([450, 350]);
      webVibrateIntervalId = window.setInterval(() => {
        navigator.vibrate([450, 350]);
      }, 1000);
    } catch {
      // Ignore vibration failures
    }
  }

  if (settings.sound === "custom") {
    const started = await startWebCustomAudioLoop();
    if (!started) {
      void playTonePreset("native");
      webLoopIntervalId = window.setInterval(() => {
        void playTonePreset("native");
      }, 1200);
    }
  } else if (settings.sound !== "none") {
    const preset = settings.sound;
    void playTonePreset(preset);
    webLoopIntervalId = window.setInterval(
      () => {
        void playTonePreset(preset);
      },
      preset === "native" ? 1200 : 1450,
    );
  }

  setRingingState(true);
  safetyTimeoutId = window.setTimeout(() => {
    void stopFocusAlert();
  }, AUTO_STOP_MS);
  return true;
}

async function startWebCustomAudioLoop(): Promise<boolean> {
  try {
    const record = await loadCustomAudioFile();
    if (!record) return false;
    const blob = new Blob([record.buffer], { type: record.type });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.loop = true;
    activeCustomObjectUrl = url;
    activeCustomAudio = audio;
    await audio.play();
    return true;
  } catch {
    return false;
  }
}