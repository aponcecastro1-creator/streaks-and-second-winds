import { useLocation, useNavigate } from "@tanstack/react-router";
import { Suspense, useEffect, useLayoutEffect, useRef, type MouseEvent, type TouchEvent } from "react";
import { HabitsView } from "@/routes/_authenticated/habitos.index";
import { BadgesView } from "@/routes/_authenticated/insignias";

const EXCLUDED =
  'input, textarea, select, [role="slider"], [role="dialog"], [role="listbox"], [data-no-swipe], [contenteditable="true"]';

function hasOpenDialog() {
  return document.querySelector('[role="dialog"]:not([data-state="closed"])') !== null;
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
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
  const activeIndex = pathname.replace(/\/$/, "") === "/insignias" ? 1 : 0;

  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const firstPaint = useRef(true);
  const suppressClickUntil = useRef(0);

  const gesture = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    lastDx: number;
    axis: "pending" | "horizontal" | "vertical";
    baseIndex: 0 | 1;
  } | null>(null);

  const snapToIndex = (index: 0 | 1, animate: boolean) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition =
      animate && !prefersReducedMotion() ? "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)" : "none";
    track.style.transform = `translate3d(${index === 0 ? "0%" : "-50%"}, 0, 0)`;
  };

  useLayoutEffect(() => {
    if (firstPaint.current) {
      firstPaint.current = false;
      snapToIndex(activeIndex, false);
      return;
    }
    snapToIndex(activeIndex, true);
  }, [activeIndex]);

  useEffect(() => {
    const onResize = () => snapToIndex(activeIndex, false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [activeIndex]);

  const onTouchStartCapture = (event: TouchEvent<HTMLDivElement>) => {
    gesture.current = null;
    const touch = event.touches[0];
    if (!touch || event.touches.length !== 1 || hasOpenDialog() || isExcluded(event.target, viewportRef.current)) {
      return;
    }
    gesture.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: performance.now(),
      lastDx: 0,
      axis: "pending",
      baseIndex: activeIndex,
    };
  };

  const onTouchMoveCapture = (event: TouchEvent<HTMLDivElement>) => {
    const g = gesture.current;
    const touch = event.touches[0];
    if (!g || !touch || event.touches.length !== 1 || hasOpenDialog()) {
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
      } else {
        return;
      }
    }

    if (g.axis !== "horizontal") return;

    g.lastDx = dx;
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;

    const width = viewport.clientWidth || window.innerWidth;
    const basePx = g.baseIndex === 0 ? 0 : -width;
    let nextPx = basePx + dx;

    if (nextPx > 0) {
      nextPx = nextPx * 0.22;
    } else if (nextPx < -width) {
      nextPx = -width + (nextPx + width) * 0.22;
    }

    track.style.transition = "none";
    track.style.transform = `translate3d(${nextPx}px, 0, 0)`;
  };

  const finishGesture = () => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.axis !== "horizontal") return;

    suppressClickUntil.current = Date.now() + 350;

    const width = viewportRef.current?.clientWidth || window.innerWidth;
    const elapsed = Math.max(1, performance.now() - g.startTime);
    const velocity = g.lastDx / elapsed;

    let targetIndex: 0 | 1 = g.baseIndex;
    if (g.baseIndex === 0 && (g.lastDx < -width * 0.28 || velocity < -0.35)) {
      targetIndex = 1;
    } else if (g.baseIndex === 1 && (g.lastDx > width * 0.28 || velocity > 0.35)) {
      targetIndex = 0;
    }

    snapToIndex(targetIndex, true);
    if (targetIndex !== activeIndex) {
      void navigate({ to: targetIndex === 0 ? "/habitos" : "/insignias" });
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
      <div ref={trackRef} className="flex h-full w-[200%] will-change-transform">
        <div className="h-full w-1/2 shrink-0 overflow-y-auto overscroll-y-contain">
          <Suspense fallback={<PagerFallback />}>
            <HabitsView />
          </Suspense>
        </div>
        <div className="h-full w-1/2 shrink-0 overflow-y-auto overscroll-y-contain">
          <Suspense fallback={<PagerFallback />}>
            <BadgesView />
          </Suspense>
        </div>
      </div>
    </div>
  );
}