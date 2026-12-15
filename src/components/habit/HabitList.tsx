import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import type { HabitState } from "@/lib/habit-engine";
import { moveHabitId, resolveDragTargetIndex, type RectLike } from "@/lib/habit-list";
import type { HabitWithChecks } from "@/lib/habits-api";
import { cn } from "@/lib/utils";
import { HabitCard } from "./HabitCard";

interface Props {
  habits: HabitWithChecks[];
  statesById: Map<string, HabitState>;
  today: string;
  compact: boolean;
  onOpenDetail?: (habitId: string) => void;
  onReorder?: (orderedIds: string[]) => void;
}

interface DragViewState {
  activeId: string;
  width: number;
  height: number;
  startLeft: number;
  startTop: number;
}

const HOLD_TOUCH_MS = 260;
const HOLD_MOUSE_MS = 220;
const MOVE_CANCEL_PX = 8;
const AUTO_SCROLL_EDGE_PX = 76;
const AUTO_SCROLL_MAX_STEP = 12;

function findScrollContainer(element: HTMLElement | null): HTMLElement | null {
  let current: HTMLElement | null = element?.parentElement ?? null;
  while (current) {
    const style = window.getComputedStyle(current);
    if (/(auto|scroll)/.test(style.overflowY) && current.scrollHeight > current.clientHeight + 2) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

function setDraggingAttribute(active: boolean) {
  if (typeof document === "undefined") return;
  if (active) {
    document.documentElement.setAttribute("data-habit-dragging", "true");
  } else {
    document.documentElement.removeAttribute("data-habit-dragging");
  }
}

export function HabitList({ habits, statesById, today, compact, onOpenDetail, onReorder }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const floatingRef = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<string, HTMLDivElement>());
  const previousPositions = useRef(new Map<string, DOMRect>());
  const previousCompact = useRef(compact);
  const previousIds = useRef<string[] | null>(null);
  const suppressClickUntilRef = useRef(0);
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const [initialEntrance, setInitialEntrance] = useState(true);
  const [liveIds, setLiveIds] = useState<string[] | null>(null);
  const [dragState, setDragState] = useState<DragViewState | null>(null);

  const pendingHoldRef = useRef<{
    habitId: string;
    pointerId: number;
    startX: number;
    startY: number;
    timerId: number;
  } | null>(null);

  const activeDragRef = useRef<{
    activeId: string;
    pointerId: number;
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    startLeft: number;
    startTop: number;
    initialIds: string[];
    latestIds: string[];
    scrollContainer: HTMLElement | null;
    rafId: number | null;
    settling: boolean;
  } | null>(null);

  const canDrag = Boolean(onReorder) && habits.length > 1;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setInitialEntrance(false);
    }, 650);
    return () => window.clearTimeout(timer);
  }, []);

  const displayHabits = useMemo(() => {
    if (!liveIds) return habits;
    const byId = new Map(habits.map((habit) => [habit.id, habit]));
    const ordered: HabitWithChecks[] = [];
    const seen = new Set<string>();

    for (const id of liveIds) {
      const habit = byId.get(id);
      if (!habit || seen.has(id)) continue;
      seen.add(id);
      ordered.push(habit);
    }

    for (const habit of habits) {
      if (!seen.has(habit.id)) {
        ordered.push(habit);
      }
    }

    return ordered;
  }, [habits, liveIds]);

  const clearPendingHold = useCallback(() => {
    const pending = pendingHoldRef.current;
    if (!pending) return;
    window.clearTimeout(pending.timerId);
    pendingHoldRef.current = null;
  }, []);

  const stopDragImmediately = useCallback(() => {
    clearPendingHold();
    const active = activeDragRef.current;
    if (active?.rafId !== null && active?.rafId !== undefined) {
      window.cancelAnimationFrame(active.rafId);
    }
    activeDragRef.current = null;
    setDraggingAttribute(false);
    setDragState(null);
    setLiveIds(null);
  }, [clearPendingHold]);

  useEffect(() => {
    return () => {
      stopDragImmediately();
    };
  }, [stopDragImmediately]);

  useEffect(() => {
    if (previousCompact.current !== compact) {
      stopDragImmediately();
    }
  }, [compact, stopDragImmediately]);

  const updateSlotOrder = useCallback((pointerX: number, pointerY: number) => {
    const drag = activeDragRef.current;
    const listNode = listRef.current;
    if (!drag || drag.settling || !listNode) return;

    const ids = drag.latestIds;
    const activeIndex = ids.indexOf(drag.activeId);
    if (activeIndex === -1) return;

    const listRect = listNode.getBoundingClientRect();
    const slots: RectLike[] = [];

    for (const id of ids) {
      const node = items.current.get(id);
      if (!node) return;
      const left = listRect.left + node.offsetLeft;
      const top = listRect.top + node.offsetTop;
      slots.push({
        left,
        top,
        right: left + node.offsetWidth,
        bottom: top + node.offsetHeight,
      });
    }

    const targetIndex = resolveDragTargetIndex(slots, activeIndex, pointerX, pointerY);
    if (targetIndex === activeIndex) return;

    const nextIds = moveHabitId(ids, drag.activeId, targetIndex);
    drag.latestIds = nextIds;
    setLiveIds(nextIds);

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(8);
    }
  }, []);

  const applyFloatingTransform = useCallback(() => {
    const drag = activeDragRef.current;
    const floating = floatingRef.current;
    if (!drag || !floating) return;
    const dx = drag.currentX - drag.startX;
    const dy = drag.currentY - drag.startY;
    floating.style.transform = `translate3d(${drag.startLeft + dx}px, ${drag.startTop + dy}px, 0) scale(1.025)`;
  }, []);

  useLayoutEffect(() => {
    if (dragState) {
      applyFloatingTransform();
    }
  }, [dragState, applyFloatingTransform]);

  useEffect(() => {
    if (!dragState) return;

    const stepAutoScroll = () => {
      const drag = activeDragRef.current;
      if (!drag || drag.settling) return;

      const container = drag.scrollContainer;
      if (container) {
        const rect = container.getBoundingClientRect();
        let delta = 0;

        if (drag.currentY < rect.top + AUTO_SCROLL_EDGE_PX) {
          const ratio = Math.min(
            1,
            (rect.top + AUTO_SCROLL_EDGE_PX - drag.currentY) / AUTO_SCROLL_EDGE_PX,
          );
          delta = -Math.ceil(ratio * AUTO_SCROLL_MAX_STEP);
        } else if (drag.currentY > rect.bottom - AUTO_SCROLL_EDGE_PX) {
          const ratio = Math.min(
            1,
            (drag.currentY - (rect.bottom - AUTO_SCROLL_EDGE_PX)) / AUTO_SCROLL_EDGE_PX,
          );
          delta = Math.ceil(ratio * AUTO_SCROLL_MAX_STEP);
        }

        if (delta !== 0) {
          const prevScroll = container.scrollTop;
          container.scrollTop += delta;
          if (container.scrollTop !== prevScroll) {
            updateSlotOrder(drag.currentX, drag.currentY);
          }
        }
      }

      drag.rafId = window.requestAnimationFrame(stepAutoScroll);
    };

    if (activeDragRef.current) {
      activeDragRef.current.rafId = window.requestAnimationFrame(stepAutoScroll);
    }

    const finishDrag = () => {
      const drag = activeDragRef.current;
      if (!drag || drag.settling) return;
      drag.settling = true;

      if (drag.rafId !== null) {
        window.cancelAnimationFrame(drag.rafId);
        drag.rafId = null;
      }

      setDraggingAttribute(false);
      suppressClickUntilRef.current = Date.now() + 450;

      const finalIds = drag.latestIds;
      const changed =
        finalIds.length === drag.initialIds.length &&
        finalIds.some((id, idx) => id !== drag.initialIds[idx]);

      let settled = false;
      const commit = () => {
        if (settled) return;
        settled = true;
        activeDragRef.current = null;
        if (changed) {
          onReorderRef.current?.(finalIds);
        }
        setDragState(null);
        setLiveIds(null);
      };

      const floating = floatingRef.current;
      const listNode = listRef.current;
      const destNode = items.current.get(drag.activeId);
      const reduceMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (
        !floating ||
        !listNode ||
        !destNode ||
        reduceMotion ||
        typeof floating.animate !== "function"
      ) {
        commit();
        return;
      }

      const listRect = listNode.getBoundingClientRect();
      const destLeft = listRect.left + destNode.offsetLeft;
      const destTop = listRect.top + destNode.offsetTop;
      const curLeft = drag.startLeft + (drag.currentX - drag.startX);
      const curTop = drag.startTop + (drag.currentY - drag.startY);

      const anim = floating.animate(
        [
          { transform: `translate3d(${curLeft}px, ${curTop}px, 0) scale(1.025)` },
          { transform: `translate3d(${destLeft}px, ${destTop}px, 0) scale(1)` },
        ],
        {
          duration: 160,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        },
      );

      anim.finished.then(commit, commit);
      window.setTimeout(commit, 200);
    };

    const onPointerMove = (event: globalThis.PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag || drag.settling || event.pointerId !== drag.pointerId) return;

      drag.currentX = event.clientX;
      drag.currentY = event.clientY;
      applyFloatingTransform();
      updateSlotOrder(event.clientX, event.clientY);
    };

    const onTouchMove = (event: globalThis.TouchEvent) => {
      const drag = activeDragRef.current;
      if (!drag || drag.settling) return;
      if (event.cancelable) {
        event.preventDefault();
      }
    };

    const onPointerEnd = (event: globalThis.PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      finishDrag();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
    window.addEventListener("blur", finishDrag);

    return () => {
      if (activeDragRef.current?.rafId !== null && activeDragRef.current?.rafId !== undefined) {
        window.cancelAnimationFrame(activeDragRef.current.rafId);
        activeDragRef.current.rafId = null;
      }
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
      window.removeEventListener("blur", finishDrag);
    };
  }, [dragState, applyFloatingTransform, updateSlotOrder]);

  useLayoutEffect(() => {
    const nextPositions = new Map<string, DOMRect>();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const compactChanged = previousCompact.current !== compact;
    const nextIds = displayHabits.map((h) => h.id);
    const prevIds = previousIds.current;
    const sameSet =
      prevIds !== null &&
      prevIds.length === nextIds.length &&
      prevIds.every((id) => items.current.has(id));
    const sameOrder =
      prevIds !== null &&
      prevIds.length === nextIds.length &&
      prevIds.every((id, index) => id === nextIds[index]);
    const activeDragId = activeDragRef.current?.activeId ?? null;

    for (const habit of displayHabits) {
      const node = items.current.get(habit.id);
      if (!node) continue;

      if (compactChanged || !sameSet || sameOrder || habit.id === activeDragId) {
        for (const anim of node.getAnimations?.() ?? []) {
          anim.cancel();
        }
      }

      const rect = node.getBoundingClientRect();
      nextPositions.set(habit.id, rect);

      if (compactChanged || !sameSet || sameOrder || reduceMotion || habit.id === activeDragId) {
        continue;
      }

      const previous = previousPositions.current.get(habit.id);
      if (!previous) continue;

      const deltaX = previous.left - rect.left;
      const deltaY = previous.top - rect.top;
      if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) continue;

      for (const anim of node.getAnimations?.() ?? []) {
        anim.cancel();
      }
      node.animate?.(
        [
          { transform: `translate3d(${deltaX}px, ${deltaY}px, 0)` },
          { transform: "translate3d(0, 0, 0)" },
        ],
        {
          duration: 200,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        },
      );
    }

    if (compactChanged && !reduceMotion && listRef.current) {
      for (const anim of listRef.current.getAnimations?.() ?? []) {
        anim.cancel();
      }
      listRef.current.animate?.(
        [
          { opacity: 0.45, transform: "translate3d(0, 6px, 0)" },
          { opacity: 1, transform: "translate3d(0, 0, 0)" },
        ],
        { duration: 200, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }

    previousPositions.current = nextPositions;
    previousCompact.current = compact;
    previousIds.current = nextIds;
  }, [displayHabits, compact]);

  useEffect(() => {
    const onPendingMove = (event: globalThis.PointerEvent) => {
      const pending = pendingHoldRef.current;
      if (!pending || event.pointerId !== pending.pointerId) return;
      if (
        Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY) > MOVE_CANCEL_PX
      ) {
        clearPendingHold();
      }
    };

    const onPendingEnd = (event: globalThis.PointerEvent) => {
      const pending = pendingHoldRef.current;
      if (!pending || event.pointerId !== pending.pointerId) return;
      clearPendingHold();
    };

    window.addEventListener("pointermove", onPendingMove, { passive: true });
    window.addEventListener("pointerup", onPendingEnd);
    window.addEventListener("pointercancel", onPendingEnd);

    return () => {
      window.removeEventListener("pointermove", onPendingMove);
      window.removeEventListener("pointerup", onPendingEnd);
      window.removeEventListener("pointercancel", onPendingEnd);
    };
  }, [clearPendingHold]);

  const handleCardPointerDown = (habitId: string, event: PointerEvent<HTMLDivElement>) => {
    if (!canDrag || activeDragRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    clearPendingHold();

    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    const delay = event.pointerType === "mouse" ? HOLD_MOUSE_MS : HOLD_TOUCH_MS;

    const timerId = window.setTimeout(() => {
      pendingHoldRef.current = null;
      const node = items.current.get(habitId);
      if (!node) return;

      const rect = node.getBoundingClientRect();
      const initialIds = habits.map((h) => h.id);
      if (!initialIds.includes(habitId)) return;

      setInitialEntrance(false);
      window.getSelection?.()?.removeAllRanges();
      setDraggingAttribute(true);
      suppressClickUntilRef.current = Date.now() + 600;

      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(18);
      }

      activeDragRef.current = {
        activeId: habitId,
        pointerId,
        startX,
        startY,
        currentX: startX,
        currentY: startY,
        startLeft: rect.left,
        startTop: rect.top,
        initialIds,
        latestIds: initialIds,
        scrollContainer: findScrollContainer(listRef.current),
        rafId: null,
        settling: false,
      };

      setLiveIds(initialIds);
      setDragState({
        activeId: habitId,
        width: rect.width,
        height: rect.height,
        startLeft: rect.left,
        startTop: rect.top,
      });
    }, delay);

    pendingHoldRef.current = {
      habitId,
      pointerId,
      startX,
      startY,
      timerId,
    };
  };

  const handleListClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (Date.now() >= suppressClickUntilRef.current) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const floatingHabit = dragState
    ? (displayHabits.find((h) => h.id === dragState.activeId) ?? null)
    : null;
  const floatingState = floatingHabit ? (statesById.get(floatingHabit.id) ?? null) : null;

  return (
    <>
      <div
        ref={listRef}
        className={cn("relative mt-6 grid", compact ? "gap-2" : "gap-4 lg:grid-cols-2")}
        data-testid="habit-list"
        onClickCapture={handleListClickCapture}
        onContextMenu={(event) => {
          if (pendingHoldRef.current || activeDragRef.current) {
            event.preventDefault();
          }
        }}
      >
        {displayHabits.map((habit, index) => {
          const state = statesById.get(habit.id);
          if (!state) return null;
          const isPlaceholder = dragState?.activeId === habit.id;

          return (
            <div
              key={habit.id}
              ref={(node) => {
                if (node) items.current.set(habit.id, node);
                else items.current.delete(habit.id);
              }}
              className={cn(
                "relative min-w-0 select-none [-webkit-touch-callout:none]",
                canDrag && !dragState && "cursor-grab",
              )}
              data-habit-id={habit.id}
              data-drag-placeholder={isPlaceholder ? "true" : undefined}
              onPointerDown={(event) => handleCardPointerDown(habit.id, event)}
            >
              {isPlaceholder && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-dashed border-progress/55 bg-progress/8"
                />
              )}
              <div className={cn(isPlaceholder && "pointer-events-none opacity-0")}>
                <HabitCard
                  habit={habit}
                  state={state}
                  today={today}
                  index={index}
                  compact={compact}
                  disableEntranceAnimation={!initialEntrance}
                  onOpenDetail={onOpenDetail}
                />
              </div>
            </div>
          );
        })}
      </div>

      {dragState &&
        floatingHabit &&
        floatingState &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={floatingRef}
            aria-hidden="true"
            className="pointer-events-none fixed left-0 top-0 z-50 select-none will-change-transform"
            style={{
              width: dragState.width,
              height: dragState.height,
            }}
          >
            <div className="rounded-2xl shadow-2xl ring-2 ring-progress/60">
              <HabitCard
                habit={floatingHabit}
                state={floatingState}
                today={today}
                compact={compact}
                disableEntranceAnimation
              />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
