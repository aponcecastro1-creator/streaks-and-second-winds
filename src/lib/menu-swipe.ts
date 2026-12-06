type MenuPath = "/habitos" | "/insignias";

/** Only deliberate horizontal gestures on the two main menus switch pages. */
export function menuSwipeDestination(path: string, dx: number, dy: number): MenuPath | null {
  if (Math.abs(dx) < 60 || Math.abs(dx) <= Math.abs(dy) * 1.5) return null;
  if (path === "/habitos" && dx < 0) return "/insignias";
  if (path === "/insignias" && dx > 0) return "/habitos";
  return null;
}