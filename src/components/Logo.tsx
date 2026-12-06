import { Link } from "@tanstack/react-router";

export function Logo() {
  return (
    <Link to="/" className="group flex shrink-0 touch-manipulation items-center gap-2.5">
      <span className="relative flex h-8 w-8 items-center justify-center">
        <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gradient-balance" />
        <span className="relative h-3.5 w-3.5 rounded-full border-2 border-background bg-foreground transition-transform duration-500 group-hover:translate-x-2" />
      </span>
      <span className="font-display text-lg font-bold tracking-tight">Balance</span>
    </Link>
  );
}
