let audioContext: AudioContext | null = null;
let unlocked: Promise<void> = Promise.resolve();

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioContext?.state === "closed") audioContext = null;
  if (audioContext) return audioContext;

  const AudioContextConstructor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextConstructor) return null;

  try {
    audioContext = new AudioContextConstructor();
    return audioContext;
  } catch {
    return null;
  }
}

/** Call synchronously from a user gesture so mobile browsers can unlock audio. */
export function prepareCompletionSound(): void {
  const context = getAudioContext();
  if (!context) return;

  if (context.state !== "suspended") {
    unlocked = Promise.resolve();
    return;
  }

  try {
    unlocked = context.resume().catch(() => {
      // A blocked or unavailable audio context must never interrupt saving.
    });
  } catch {
    unlocked = Promise.resolve();
  }
}

/** A two-note chime, generated locally without audio files or dependencies. */
export const COMPLETION_SOUND_PEAK = 0.28;

export function playCompletionSound(): void {
  const context = getAudioContext();
  if (!context) return;

  void unlocked
    .then(() => {
      if (context.state !== "running") return;

      const now = context.currentTime;
      const volume = context.createGain();
      volume.gain.setValueAtTime(0.0001, now);
      volume.gain.exponentialRampToValueAtTime(COMPLETION_SOUND_PEAK, now + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      volume.connect(context.destination);

      [659.25, 987.77].forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const start = now + index * 0.065;
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(frequency, start);
        oscillator.connect(volume);
        oscillator.start(start);
        oscillator.stop(now + 0.31);
        oscillator.onended = () => {
          oscillator.disconnect();
          if (index === 1) volume.disconnect();
        };
      });
    })
    .catch(() => {
      // Audio feedback is optional; ignore browser and device audio failures.
    });
}
