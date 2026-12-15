import { Lightbulb } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";
import { Arrow as TooltipArrow } from "@radix-ui/react-tooltip";
import { useEffect, useState } from "react";
import { HabitRecommendations } from "@/components/HabitRecommendations";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export function HabitGuideButton() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    if (pathname !== "/habitos" && pathname !== "/habitos/") return;
    try {
      if (window.sessionStorage.getItem("balance:habit-guide-hint")) return;
      window.sessionStorage.setItem("balance:habit-guide-hint", "shown");
      setShowHint(true);
    } catch {
      // Without session storage, keep manual access without repeating the hint.
    }
  }, [pathname]);

  useEffect(() => {
    if (!showHint) return;
    const timer = window.setTimeout(() => setShowHint(false), 3000);
    return () => window.clearTimeout(timer);
  }, [showHint]);

  return (
    <Sheet
      onOpenChange={(open) => {
        if (open) setShowHint(false);
      }}
    >
      <TooltipProvider delayDuration={300}>
        <Tooltip open={showHint}>
          <TooltipTrigger asChild>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0 px-2 text-midpoint"
                aria-label="Guía de hábitos"
              >
                <Lightbulb />
              </Button>
            </SheetTrigger>
          </TooltipTrigger>
          <TooltipContent
            side="bottom"
            sideOffset={8}
            className="overflow-visible duration-200 motion-reduce:animate-none"
          >
            Guía de hábitos
            <TooltipArrow className="fill-primary" width={12} height={6} />
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <SheetContent
        side="right"
        className="flex w-full flex-col p-0 pt-[calc(3.5rem+env(safe-area-inset-top))] sm:max-w-lg motion-reduce:animate-none motion-reduce:transition-none"
        data-no-swipe
      >
        <SheetTitle className="sr-only">Guía de hábitos</SheetTitle>
        <SheetDescription className="sr-only">
          Consejos de Hábitos Atómicos y evidencia sobre la formación de hábitos.
        </SheetDescription>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain break-words">
          <HabitRecommendations />
        </div>
      </SheetContent>
    </Sheet>
  );
}
