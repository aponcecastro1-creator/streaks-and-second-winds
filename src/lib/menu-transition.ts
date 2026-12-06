/** Animate only the two main menus; details and forms keep normal navigation. */
export function menuTransition(from: string, to: string) {
  const source = from.replace(/\/$/, "");
  const destination = to.replace(/\/$/, "");
  if (source === "/habitos" && destination === "/insignias") {
    return { types: ["menu-forward"] };
  }
  if (source === "/insignias" && destination === "/habitos") {
    return { types: ["menu-backward"] };
  }
  return false;
}