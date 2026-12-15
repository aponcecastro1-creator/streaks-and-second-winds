import { useRef, type MouseEvent, type TouchEvent } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { menuSwipeDestination } from "@/lib/menu-swipe";
import { menuTransition } from "@/lib/menu-transition";

const MAIN_MENUS = new Set(["/habitos", "/tiempo", "/insignias"]);
const excluded =
  'input, textarea, select, [role="slider"], [role="dialog"], [role="listbox"], [data-no-swipe], [contenteditable="true"]';

function hasOpenDialog() {
  return document.querySelector('[role="dialog"]:not([data-state="closed"])') !== null;
}

function isExcluded(target: EventTarget, container: HTMLElement) {
  if (!(target instanceof Element) || target.closest(excluded)) return true;
  // Preserve gestures in calendars and other independently scrolling tools.
  for (
    let element: Element | null = target;
    element && element !== container;
    element = element.parentElement
  ) {
    if (
      element.scrollWidth > element.clientWidth &&
      /auto|scroll/.test(getComputedStyle(element).overflowX)
    )
      return true;
  }
  return false;
}

export function useMenuSwipe() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const gesture = useRef<{ x: number; y: number; path: string } | null>(null);
  const suppressClickUntil = useRef(0);
  const cancel = () => {
    gesture.current = null;
  };

  return {
    onTouchStartCapture(event: TouchEvent<HTMLDivElement>) {
      cancel();
      suppressClickUntil.current = 0;
      const touch = event.touches[0];
      if (
        !touch ||
        event.touches.length !== 1 ||
        hasOpenDialog() ||
        isExcluded(event.target, event.currentTarget)
      )
        return;
      const normalized = pathname.replace(/\/$/, "");
      if (!MAIN_MENUS.has(normalized)) return;
      gesture.current = { x: touch.clientX, y: touch.clientY, path: normalized };
    },
    onTouchMoveCapture(event: TouchEvent<HTMLDivElement>) {
      const start = gesture.current;
      const touch = event.touches[0];
      if (!start || !touch) return;
      const dx = Math.abs(touch.clientX - start.x);
      const dy = Math.abs(touch.clientY - start.y);
      // Once scrolling vertically, never reinterpret that gesture as navigation.
      if (hasOpenDialog() || event.touches.length !== 1 || (dy > 12 && dy > dx)) cancel();
    },
    onTouchEndCapture(event: TouchEvent<HTMLDivElement>) {
      const start = gesture.current;
      cancel();
      const touch = event.changedTouches[0];
      if (!start || !touch || hasOpenDialog() || start.path !== pathname.replace(/\/$/, "")) return;
      const to = menuSwipeDestination(start.path, touch.clientX - start.x, touch.clientY - start.y);
      if (to) {
        // Capture the follow-up click before a button or link can activate.
        suppressClickUntil.current = Date.now() + 500;
        if (event.cancelable) event.preventDefault();
        void navigate({ to, viewTransition: menuTransition(start.path, to) });
      }
    },
    onClickCapture(event: MouseEvent<HTMLDivElement>) {
      if (Date.now() >= suppressClickUntil.current) return;
      event.preventDefault();
      event.stopPropagation();
    },
    onTouchCancelCapture: cancel,
  };
}
