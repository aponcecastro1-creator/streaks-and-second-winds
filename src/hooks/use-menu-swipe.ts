import { useRef, type TouchEvent } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { menuSwipeDestination } from "@/lib/menu-swipe";

const excluded = 'a, button, input, textarea, select, [role="button"], [role="slider"], [role="dialog"], [role="listbox"], [data-no-swipe], [contenteditable="true"]';

function isExcluded(target: EventTarget, container: HTMLElement) {
  if (!(target instanceof Element) || target.closest(excluded)) return true;
  // Preserve gestures in calendars and other independently scrolling tools.
  for (let element: Element | null = target; element && element !== container; element = element.parentElement) {
    if (element.scrollWidth > element.clientWidth && /auto|scroll/.test(getComputedStyle(element).overflowX)) return true;
  }
  return false;
}

export function useMenuSwipe() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const gesture = useRef<{ x: number; y: number; path: string } | null>(null);
  const cancel = () => { gesture.current = null; };

  return {
    onTouchStart(event: TouchEvent<HTMLDivElement>) {
      cancel();
      const touch = event.touches[0];
      if (!touch || event.touches.length !== 1 || isExcluded(event.target, event.currentTarget)) return;
      gesture.current = { x: touch.clientX, y: touch.clientY, path: pathname.replace(/\/$/, "") };
    },
    onTouchMove(event: TouchEvent<HTMLDivElement>) {
      const start = gesture.current;
      const touch = event.touches[0];
      if (!start || !touch) return;
      const dx = Math.abs(touch.clientX - start.x);
      const dy = Math.abs(touch.clientY - start.y);
      // Once scrolling vertically, never reinterpret that gesture as navigation.
      if (event.touches.length !== 1 || (dy > 12 && dy > dx)) cancel();
    },
    onTouchEnd(event: TouchEvent<HTMLDivElement>) {
      const start = gesture.current;
      cancel();
      const touch = event.changedTouches[0];
      if (!start || !touch || start.path !== pathname.replace(/\/$/, "")) return;
      const to = menuSwipeDestination(start.path, touch.clientX - start.x, touch.clientY - start.y);
      if (to) void navigate({ to });
    },
    onTouchCancel: cancel,
  };
}