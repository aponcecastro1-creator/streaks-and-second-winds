import { format } from "date-fns";
import { es } from "date-fns/locale";
import { parseISODate, type ISODate } from "./habit-engine";

function toLocalDate(iso: ISODate) {
  const ms = parseISODate(iso);
  const d = new Date(ms);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function formatDay(iso: ISODate, pattern = "d 'de' MMMM") {
  return format(toLocalDate(iso), pattern, { locale: es });
}

export function formatShort(iso: ISODate) {
  return format(toLocalDate(iso), "d MMM", { locale: es });
}

export function signed(n: number) {
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0";
}

export function plural(n: number, one: string, many: string) {
  return `${n} ${Math.abs(n) === 1 ? one : many}`;
}
