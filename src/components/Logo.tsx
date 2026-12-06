import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

type LogoProps = {
  /** Oculta la palabra "Balance" en pantallas muy estrechas para dejar espacio a los menús. */
  compactOnMobile?: boolean;
};

export function Logo({ compactOnMobile = false }: LogoProps) {
  return (
    <Link to="/" className="group flex shrink-0 touch-manipulation items-center gap-2.5">
      <span className="relative flex h-8 w-8 items-center justify-center">
        <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gradient-balance" />
        <span className="relative h-3.5 w-3.5 rounded-full border-2 border-background bg-foreground transition-transform duration-500 group-hover:translate-x-2" />
      </span>
      <span
        className={cn(
          "font-display text-lg font-bold tracking-tight",
          compactOnMobile && "hidden min-[380px]:inline",
        )}
      >
        Balance
      </span>
    </Link>
  );
}
