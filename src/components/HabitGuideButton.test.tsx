import { StrictMode } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HabitGuideButton } from "./HabitGuideButton";

const route = vi.hoisted(() => ({ pathname: "/habitos" }));
vi.mock("@tanstack/react-router", () => ({
  useRouterState: () => route.pathname,
}));
vi.mock("@/components/HabitRecommendations", () => ({ HabitRecommendations: () => null }));

describe("Aviso de la guía", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    vi.useFakeTimers();
    window.sessionStorage.clear();
    route.pathname = "/habitos";
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("desaparece después de exactamente 3 segundos incluso en StrictMode", () => {
    render(
      <StrictMode>
        <HabitGuideButton />
      </StrictMode>,
    );
    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("se muestra solo en la primera entrada a hábitos de la sesión", () => {
    route.pathname = "/insignias";
    const view = render(<HabitGuideButton />);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    route.pathname = "/habitos";
    view.rerender(<HabitGuideButton />);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    view.unmount();
    render(<HabitGuideButton />);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    act(() => {
      screen.getByRole("button", { name: "Guía de hábitos" }).focus();
    });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
