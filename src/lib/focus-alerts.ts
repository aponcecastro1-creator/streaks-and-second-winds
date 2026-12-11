export type FocusSoundPreset = "chime" | "bell" | "digital" | "custom" | "none";

export interface FocusAlertSettings {
  sound: FocusSoundPreset;
  vibrate: boolean;
  customSoundName: string | null;
}

const ALERT_SETTINGS_KEY = "balance:focus-alerts:v1";
const IDB_NAME = "balance-focus-audio";
const IDB_STORE = "files";
const IDB_KEY = "ringtone";

let audioCtx: AudioContext | null = null;
let activeCustomAudio: HTMLAudioElement | null = null;

interface StoredAudioRecord {
  buffer: ArrayBuffer;
  type: string;
  name: string;
}

export function loadFocusAlertSettings(): FocusAlertSettings {
  if (typeof window === "undefined") {
    return { sound: "bell", vibrate: true, customSoundName: null };
  }
  try {
    const raw = window.localStorage.getItem(ALERT_SETTINGS_KEY);
    if (!raw) return { sound: "bell", vibrate: true, customSoundName: null };
    const parsed = JSON.parse(raw) as Partial<FocusAlertSettings>;
    const validSound: FocusSoundPreset =
      parsed.sound === "chime" ||
      parsed.sound === "bell" ||
      parsed.sound === "digital" ||
      parsed.sound === "custom" ||
      parsed.sound === "none"
        ? parsed.sound
        : "bell";
    return {
      sound: validSound,
      vibrate: typeof parsed.vibrate === "boolean" ? parsed.vibrate : true,
      customSoundName: typeof parsed.customSoundName === "string" ? parsed.customSoundName : null,
    };
  } catch {
    return { sound: "bell", vibrate: true, customSoundName: null };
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

async function playTonePreset(preset: "chime" | "bell" | "digital"): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    await ctx.resume().catch(() => {});
  }
  if (ctx.state !== "running") return;

  const now = ctx.currentTime;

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
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.2);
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

export function stopCustomAudioPreview(): void {
  if (activeCustomAudio) {
    activeCustomAudio.pause();
    activeCustomAudio.currentTime = 0;
    activeCustomAudio = null;
  }
}

export async function playFocusAlert(settings: FocusAlertSettings): Promise<void> {
  if (settings.vibrate && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate([280, 120, 280, 120, 420]);
    } catch {
      // Ignore vibration failures
    }
  }

  if (settings.sound === "none") return;

  if (settings.sound === "custom") {
    try {
      const record = await loadCustomAudioFile();
      if (record) {
        stopCustomAudioPreview();
        const blob = new Blob([record.buffer], { type: record.type });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        activeCustomAudio = audio;
        const cleanup = () => {
          URL.revokeObjectURL(url);
          if (activeCustomAudio === audio) activeCustomAudio = null;
        };
        audio.onended = cleanup;
        audio.onerror = cleanup;
        await audio.play();
        return;
      }
    } catch {
      // Fallback to bell if custom file fails
    }
    await playTonePreset("bell");
    return;
  }

  await playTonePreset(settings.sound);
}