import { useEffect, useState } from "react";

const key = "omni.backup.nextReminder.v1";
const day = 86_400_000;
const changed = "omni-backup-scheduled";

function schedule(days: number) {
  try {
    localStorage.setItem(key, String(Date.now() + days * day));
    window.dispatchEvent(new Event(changed));
  } catch { /* A reminder must never prevent saving or downloading. */ }
}

export function useBackupReminder(enabled: boolean) {
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let timer: number;
    const check = () => {
      clearTimeout(timer);
      try {
        const now = Date.now();
        let next = Number(localStorage.getItem(key));
        if (!Number.isSafeInteger(next) || next <= 0 || next > now + 30 * day) {
          next = now + 30 * day;
          localStorage.setItem(key, String(next));
        }
        setDue(now >= next);
        // A 30-day timeout exceeds the browser's signed 32-bit timer range.
        if (next > now) timer = window.setTimeout(check, Math.min(day, next - now));
      } catch { setDue(false); }
    };
    const sync = (event: StorageEvent) => {
      if (event.key === key) check();
    };
    check();
    window.addEventListener(changed, check);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(changed, check);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", check);
    };
  }, [enabled]);
  return {
    due: enabled && due,
    later: () => { setDue(false); schedule(7); },
    downloaded: () => { setDue(false); schedule(30); },
  };
}
