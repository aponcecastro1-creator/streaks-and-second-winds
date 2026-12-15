import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMenuSwipe } from "./use-menu-swipe";

const state = vi.hoisted(() => ({ pathname: "/habitos", navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  useLocation: () => ({ pathname: state.pathname }),
  useNavigate: () => state.navigate,
}));

function Harness({
  onClick = () => {},
  dialog = false,
}: {
  onClick?: () => void;
  dialog?: boolean;
}) {
  return (
    <div {...useMenuSwipe()}>
      <button onClick={onClick}>Acción</button>
      <a href="/habitos/example" onClick={onClick}>
        Detalle
      </a>
      <input aria-label="Texto" />
      <div data-testid="scroll" style={{ overflowX: "auto" }}>
        Calendario
      </div>
      {dialog && (
        <div role="dialog" data-state="open">
          <button>Editar</button>
        </div>
      )}
    </div>
  );
}

function swipe(target: Element, dx = -100, dy = 0) {
  fireEvent.touchStart(target, { touches: [{ clientX: 200, clientY: 100 }] });
  fireEvent.touchMove(target, { touches: [{ clientX: 200 + dx, clientY: 100 + dy }] });
  fireEvent.touchEnd(target, {
    touches: [],
    changedTouches: [{ clientX: 200 + dx, clientY: 100 + dy }],
  });
}

beforeEach(() => {
  state.pathname = "/habitos";
  state.navigate.mockClear();
});
afterEach(cleanup);

describe("menu swipe interactions", () => {
  it("swipes from buttons without activating their action", () => {
    const action = vi.fn();
    render(<Harness onClick={action} />);
    const button = screen.getByRole("button", { name: "Acción" });
    swipe(button);
    fireEvent.click(button);
    expect(state.navigate).toHaveBeenCalledWith({
      to: "/tiempo",
      viewTransition: { types: ["menu-forward"] },
    });
    expect(action).not.toHaveBeenCalled();
  });

  it("swipes back from links without opening the linked detail", () => {
    state.pathname = "/tiempo";
    const action = vi.fn();
    render(<Harness onClick={action} />);
    const link = screen.getByRole("link");
    swipe(link, 100);
    fireEvent.click(link);
    expect(state.navigate).toHaveBeenCalledWith({
      to: "/habitos",
      viewTransition: { types: ["menu-backward"] },
    });
    expect(action).not.toHaveBeenCalled();
  });

  it("keeps normal taps functional, including the next tap after a swipe", () => {
    const action = vi.fn();
    render(<Harness onClick={action} />);
    const button = screen.getByRole("button");
    swipe(button, -5);
    fireEvent.click(button);
    expect(action).toHaveBeenCalledTimes(1);
    expect(state.navigate).not.toHaveBeenCalled();
    swipe(button);
    swipe(button, 0);
    fireEvent.click(button);
    expect(action).toHaveBeenCalledTimes(2);
  });

  it("disables gestures everywhere when an editing dialog is open", () => {
    render(<Harness dialog />);
    swipe(screen.getByRole("button", { name: "Editar" }));
    swipe(screen.getByRole("button", { name: "Acción" }));
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("preserves editable fields", () => {
    render(<Harness />);
    swipe(screen.getByRole("textbox"));
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("preserves independent horizontal scrolling", () => {
    render(<Harness />);
    const scroll = screen.getByTestId("scroll");
    Object.defineProperties(scroll, { scrollWidth: { value: 500 }, clientWidth: { value: 200 } });
    swipe(scroll);
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("preserves vertical scrolling", () => {
    render(<Harness />);
    swipe(screen.getByRole("button"), -100, 160);
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it("does not navigate from habit details", () => {
    state.pathname = "/habitos/example";
    render(<Harness />);
    swipe(screen.getByRole("button"));
    expect(state.navigate).not.toHaveBeenCalled();
  });
});
