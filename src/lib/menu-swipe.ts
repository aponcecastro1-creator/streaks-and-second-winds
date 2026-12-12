const MENU_ORDER = ["/habitos", "/tiempo", "/calendario", "/misiones"] as const;

export type MenuPath = (typeof MENU_ORDER)[number];

/** Only deliberate horizontal gestures on the main menus switch pages. */
export function menuSwipeDestination(path: string, dx: number, dy: number): MenuPath | null {
  if (Math.abs(dx) < 60 || Math.abs(dx) <= Math.abs(dy) * 1.5) return null;
  const normalized = path.replace(/\/$/, "");
  const index = MENU_ORDER.indexOf(normalized as MenuPath);
  if (index === -1) return null;
  if (dx < 0 && index < MENU_ORDER.length - 1) return MENU_ORDER[index + 1];
  if (dx > 0 && index > 0) return MENU_ORDER[index - 1];
  return null;
}