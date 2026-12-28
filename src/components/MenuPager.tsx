import { useLocation, useNavigate } from "@tanstack/react-router";
import {
  Suspense,
  startTransition,
  useEffect,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type TouchEvent,
} from "react";
import { HabitsView } from "@/routes/_authenticated/habitos.index";
import { BadgesView } from "@/routes/_authenticated/insignias";
import { TimeView } from "@/routes/_authenticated/tiempo";

const MENU_ROUTES = ["/habitos", "/tiempo", "/insignias"] as const;
type MenuIndex = 0 | 1 | 2;

const EXCLUDED =
  'input, textarea, select, [role="slider"], [role="dialog"], [role="listbox"], [data-no-swipe], [contenteditable="true"]';

function hasOpenDialog() {
  return document.querySelector('[role="dialog"]:not([data-state="closed"])') !== null;
}

function isHabitDragging() {
  return (
    typeof document !== "undefined" && document.documentElement.hasAttribute("data-habit-dragging")
  );
}

function isExcluded(target: EventTarget | null, container: HTMLElement | null) {
  if (!(target instanceof Element) || !container || target.closest(EXCLUDED)) return true;
  for (let el: Element | null = target; el && el !== container; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) {
      return true;
    }
  }
  return false;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function getMenuIndex(pathname: string): MenuIndex {
  const normalized = pathname.replace(/\/$/, "");
  if (normalized === "/tiempo") return 1;
  if (normalized === "/insignias") return 2;
  return 0;
}

function PagerFallback() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="h-40 animate-pulse rounded-2xl bg-card" />
    </main>
  );
}

export function MenuPager() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const activeIndex = getMenuIndex(pathname);

  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const firstPaint = useRef(true);
  const suppressClickUntil = useRef(0);
  const snappedIndexRef = useRef<MenuIndex | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const pendingDragPxRef = useRef<number | null>(null);

  const gesture = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    dragOffset: number;
    lastDx: number;
    width: number;
    axis: "pending" | "horizontal" | "vertical";
    baseIndex: MenuIndex;
  } | null>(null);

  const cancelPendingFrame = () => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    pendingDragPxRef.current = null;
  };

  const snapToIndex = (index: MenuIndex, animate: boolean) => {
    const track = trackRef.current;
    if (!track) return;
    snappedIndexRef.current = index;
    const shouldAnimate = animate && !prefersReducedMotion();
    if (shouldAnimate) {
      const width = viewportRef.current?.clientWidth || window.innerWidth;
      track.style.transition = "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";
      track.style.transform = `translate3d(${-index * width}px, 0, 0)`;
      return;
    }
    track.style.transition = "none";
    const offsetPct = index * -(100 / MENU_ROUTES.length);
    track.style.transform = `translate3d(${offsetPct}%, 0, 0)`;
  };

  useLayoutEffect(() => {
    if (firstPaint.current) {
      firstPaint.current = false;
      snapToIndex(activeIndex, false);
      return;
    }
    if (snappedIndexRef.current === activeIndex) {
      return;
    }
    snapToIndex(activeIndex, true);
  }, [activeIndex]);

  useEffect(() => {
    const onResize = () => snapToIndex(activeIndex, false);
    window.addEventListener("resize", onResize);
    return () => {
      cancelPendingFrame();
      window.removeEventListener("resize", onResize);
    };
  }, [activeIndex]);

  const onTouchStartCapture = (event: TouchEvent<HTMLDivElement>) => {
    cancelPendingFrame();
    gesture.current = null;
    const touch = event.touches[0];
    if (
      !touch ||
      event.touches.length !== 1 ||
      hasOpenDialog() ||
      isHabitDragging() ||
      isExcluded(event.target, viewportRef.current)
    ) {
      return;
    }
    gesture.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: performance.now(),
      dragOffset: 0,
      lastDx: 0,
      width: viewportRef.current?.clientWidth || window.innerWidth,
      axis: "pending",
      baseIndex: activeIndex,
    };
  };

  const onTouchMoveCapture = (event: TouchEvent<HTMLDivElement>) => {
    if (isHabitDragging()) {
      cancelPendingFrame();
      gesture.current = null;
      return;
    }

    const g = gesture.current;
    const touch = event.touches[0];
    if (!g || !touch || event.touches.length !== 1 || hasOpenDialog()) {
      cancelPendingFrame();
      gesture.current = null;
      return;
    }

    const dx = touch.clientX - g.startX;
    const dy = touch.clientY - g.startY;

    if (g.axis === "pending") {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        g.axis = "vertical";
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        g.axis = "horizontal";
        g.dragOffset = dx;
        g.startTime = performance.now();
        if (trackRef.current) {
          trackRef.current.style.transition = "none";
        }
      } else {
        return;
      }
    }

    if (g.axis !== "horizontal") return;

    const effectiveDx = dx - g.dragOffset;
    g.lastDx = effectiveDx;

    const basePx = -g.baseIndex * g.width;
    const minPx = -(MENU_ROUTES.length - 1) * g.width;
    let nextPx = basePx + effectiveDx;

    if (nextPx > 0) {
      nextPx = nextPx * 0.22;
    } else if (nextPx < minPx) {
      nextPx = minPx + (nextPx - minPx) * 0.22;
    }

    pendingDragPxRef.current = nextPx;
    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        const track = trackRef.current;
        const px = pendingDragPxRef.current;
        if (track && px !== null) {
          track.style.transform = `translate3d(${px}px, 0, 0)`;
        }
      });
    }
  };

  const finishGesture = () => {
    const g = gesture.current;
    gesture.current = null;
    cancelPendingFrame();
    if (isHabitDragging() || !g || g.axis !== "horizontal") return;

    suppressClickUntil.current = Date.now() + 350;

    const elapsed = Math.max(1, performance.now() - g.startTime);
    const velocity = g.lastDx / elapsed;

    let targetIndex: MenuIndex = g.baseIndex;
    if (g.baseIndex < 2 && (g.lastDx < -g.width * 0.22 || velocity < -0.28)) {
      targetIndex = (g.baseIndex + 1) as MenuIndex;
    } else if (g.baseIndex > 0 && (g.lastDx > g.width * 0.22 || velocity > 0.28)) {
      targetIndex = (g.baseIndex - 1) as MenuIndex;
    }

    snapToIndex(targetIndex, true);
    if (targetIndex !== activeIndex) {
      requestAnimationFrame(() => {
        startTransition(() => {
          void navigate({ to: MENU_ROUTES[targetIndex] });
        });
      });
    }
  };

  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (Date.now() >= suppressClickUntil.current) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div
      ref={viewportRef}
      className="relative min-h-0 flex-1 touch-pan-y overflow-hidden"
      onTouchStartCapture={onTouchStartCapture}
      onTouchMoveCapture={onTouchMoveCapture}
      onTouchEndCapture={finishGesture}
      onTouchCancelCapture={finishGesture}
      onClickCapture={onClickCapture}
    >
      <div
        ref={trackRef}
        onTransitionEnd={(event) => {
          if (event.target !== trackRef.current || event.propertyName !== "transform") return;
          const idx = snappedIndexRef.current ?? activeIndex;
          snapToIndex(idx, false);
        }}
        className="flex h-full w-[300%] will-change-transform"
      >
        <div className="h-full w-1/3 shrink-0 transform-gpu overflow-y-auto overscroll-y-contain [contain:layout_paint]">
          <Suspense fallback={<PagerFallback />}>
            <HabitsView />
          </Suspense>
        </div>
        <div className="h-full w-1/3 shrink-0 transform-gpu overflow-y-auto overscroll-y-contain [contain:layout_paint]">
          <Suspense fallback={<PagerFallback />}>
            <TimeView />
          </Suspense>
        </div>
        <div className="h-full w-1/3 shrink-0 transform-gpu overflow-y-auto overscroll-y-contain [contain:layout_paint]">
          <Suspense fallback={<PagerFallback />}>
            <BadgesView />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
