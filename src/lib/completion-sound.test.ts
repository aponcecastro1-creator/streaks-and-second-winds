import { beforeEach, describe, expect, it, vi } from "vitest";

type OscillatorMock = {
  type: string;
  frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
};

function installAudioContext(state: "running" | "suspended", resumeRejects = false) {
  const oscillators: OscillatorMock[] = [];
  const context = {
    state,
    currentTime: 1,
    destination: {},
    resume: vi.fn(() => {
      if (resumeRejects) return Promise.reject(new Error("blocked"));
      context.state = "running";
      return Promise.resolve();
    }),
    createGain: () => ({
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    }),
    createOscillator: () => {
      const oscillator: OscillatorMock = {
        type: "sine",
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
      oscillators.push(oscillator);
      return oscillator;
    },
  };
  const Constructor = function () {
    return context;
  };
  Object.defineProperty(window, "AudioContext", {
    configurable: true,
    value: Constructor,
  });
  return { context, oscillators };
}

describe("completion sound", () => {
  beforeEach(() => {
    vi.resetModules();
    Reflect.deleteProperty(window, "AudioContext");
  });

  it("does nothing when the browser does not provide Web Audio", async () => {
    const { playCompletionSound, prepareCompletionSound } = await import("./completion-sound");
    expect(() => {
      prepareCompletionSound();
      playCompletionSound();
    }).not.toThrow();
  });

  it("unlocks audio from the interaction and plays a light two-note chime", async () => {
    const { context, oscillators } = installAudioContext("suspended");
    const { playCompletionSound, prepareCompletionSound } = await import("./completion-sound");

    prepareCompletionSound();
    playCompletionSound();
    await vi.waitFor(() => expect(oscillators).toHaveLength(2));

    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(oscillators.every((oscillator) => oscillator.start.mock.calls.length === 1)).toBe(true);
  });

  it("silently skips playback when the browser blocks audio", async () => {
    const { oscillators } = installAudioContext("suspended", true);
    const { playCompletionSound, prepareCompletionSound } = await import("./completion-sound");

    prepareCompletionSound();
    playCompletionSound();
    await Promise.resolve();
    await Promise.resolve();

    expect(oscillators).toHaveLength(0);
  });
});
