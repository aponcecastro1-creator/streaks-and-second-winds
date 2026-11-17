import { useEffect, useState } from "react";
import { localToday } from "./habit-engine";

/** Local date that updates itself when midnight passes, plus time left in the day. */
export function useToday() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const msLeft = midnight.getTime() - now.getTime();
  return {
    today: localToday(now),
    hoursLeft: Math.floor(msLeft / 3_600_000),
    minutesLeft: Math.floor((msLeft % 3_600_000) / 60_000),
  };
}
