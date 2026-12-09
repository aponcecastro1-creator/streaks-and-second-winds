import { Lightbulb } from "lucide-react";
import { HabitRecommendations } from "@/components/HabitRecommendations";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export function HabitGuideButton() {
  return (
    <Sheet>
      <TooltipProvider delayDuration={300}>
        <Tooltip>
          <TooltipTrigger asChild>
            <SheetTrigger asChild>
              <Button variant="ghost" size="sm" className="shrink-0 px-2 text-midpoint" aria-label="Guía de hábitos">
                <Lightbulb />
              </Button>
            </SheetTrigger>
          </TooltipTrigger>
          <TooltipContent>Guía de hábitos</TooltipContent>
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