import { afterEach, describe, expect, it, vi } from "vitest";
import { triggerHaptic } from "./haptics";

describe("triggerHaptic", () => {
  const originalVibrate = navigator.vibrate;

  afterEach(() => {
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      writable: true,
      value: originalVibrate,
    });
  });

  it("calls navigator.vibrate with the requested pattern", () => {
    const vibrateMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      writable: true,
      value: vibrateMock,
    });

    expect(triggerHaptic([20, 45, 32])).toBe(true);
    expect(vibrateMock).toHaveBeenCalledWith([20, 45, 32]);
  });

  it("returns false gracefully when vibrate is unavailable", () => {
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      writable: true,
      value: undefined,
    });

    expect(triggerHaptic(22)).toBe(false);
  });
});
