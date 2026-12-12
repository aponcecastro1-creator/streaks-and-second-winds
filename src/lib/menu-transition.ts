const MENU_ORDER = ["/habitos", "/tiempo", "/calendario", "/misiones"] as const;

/** Animate only the main menus; details and forms keep normal navigation. */
export function menuTransition(from: string, to: string) {
  const source = from.replace(/\/$/, "");
  const destination = to.replace(/\/$/, "");
  const fromIndex = MENU_ORDER.indexOf(source as (typeof MENU_ORDER)[number]);
  const toIndex = MENU_ORDER.indexOf(destination as (typeof MENU_ORDER)[number]);

  if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
    return false;
  }

  return { types: [fromIndex < toIndex ? "menu-forward" : "menu-backward"] };
}