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
  const items = useRef(new Map<string, HTMLDivElement>());
  const previousPositions = useRef(new Map<string, DOMRect>());

  useLayoutEffect(() => {
    const nextPositions = new Map<string, DOMRect>();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const habit of habits) {
      const node = items.current.get(habit.id);
      if (!node) continue;
      const rect = node.getBoundingClientRect();
      nextPositions.set(habit.id, rect);
      const previous = previousPositions.current.get(habit.id);
      if (!previous || reduceMotion) continue;
      const deltaX = previous.left - rect.left;
      const deltaY = previous.top - rect.top;
      if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) continue;
      node.animate(
        [
          { transform: `translate(${deltaX}px, ${deltaY}px)` },
          { transform: "translate(0, 0)" },
        ],
        { duration: 320, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
    }
    previousPositions.current = nextPositions;
  }, [habits, compact]);

  return (
    <div className={cn("mt-6 grid", compact ? "gap-2" : "gap-4 lg:grid-cols-2")} data-testid="habit-list">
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