import { useLayoutEffect, useRef } from "react";
import type { HabitState } from "@/lib/habit-engine";
import type { HabitWithChecks } from "@/lib/habits-api";
import { cn } from "@/lib/utils";
import { HabitCard } from "./HabitCard";

interface Props {
  habits: HabitWithChecks[];
  statesById: Map<string, HabitState>;
  today: string;
  compact: boolean;
  onOpenDetail?: (habitId: string) => void;
}

export function HabitList({ habits, statesById, today, compact, onOpenDetail }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<string, HTMLDivElement>());
  const previousPositions = useRef(new Map<string, DOMRect>());
  const previousCompact = useRef(compact);
  const previousIds = useRef<string[] | null>(null);

  useLayoutEffect(() => {
    const nextPositions = new Map<string, DOMRect>();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const compactChanged = previousCompact.current !== compact;
    const nextIds = habits.map((h) => h.id);
    const prevIds = previousIds.current;
    const sameSet =
      prevIds !== null &&
      prevIds.length === nextIds.length &&
      prevIds.every((id) => items.current.has(id));

    for (const habit of habits) {
      const node = items.current.get(habit.id);
      if (!node) continue;

      if (compactChanged || !sameSet) {
        for (const anim of node.getAnimations?.() ?? []) {
          anim.cancel();
        }
      }

      const rect = node.getBoundingClientRect();
      nextPositions.set(habit.id, rect);

      if (compactChanged || !sameSet || reduceMotion) continue;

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
        { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }

    if ((compactChanged || (prevIds !== null && !sameSet)) && !reduceMotion && listRef.current) {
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
  }, [habits, compact]);

  return (
    <div
      ref={listRef}
      className={cn("mt-6 grid", compact ? "gap-2" : "gap-4 lg:grid-cols-2")}
      data-testid="habit-list"
    >
      {habits.map((habit, index) => {
        const state = statesById.get(habit.id);
        if (!state) return null;
        return (
          <div
            key={habit.id}
            ref={(node) => {
              if (node) items.current.set(habit.id, node);
              else items.current.delete(habit.id);
            }}
            className="min-w-0"
            data-habit-id={habit.id}
          >
            <HabitCard
              habit={habit}
              state={state}
              today={today}
              index={index}
              compact={compact}
              onOpenDetail={onOpenDetail}
            />
          </div>
        );
      })}
    </div>
  );
}