export type HapticPattern = number | number[];

export function triggerHaptic(pattern: HapticPattern = 20): boolean {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return false;
  }
  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}
