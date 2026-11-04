"use client";

import { useEffect, useRef, useState } from "react";

/** Signs the user out after a period without keyboard, pointer or scroll activity, with a one-minute warning. */
export function IdleLogout({ minutes, action }: { minutes: number; action: () => Promise<void> }) {
  const [warning, setWarning] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    if (!minutes || minutes <= 0) return;
    const limit = minutes * 60_000;
    last.current = Date.now();
    const key = "bh-last-activity";
    const touch = () => { last.current = Date.now(); setWarning(false); try { localStorage.setItem(key, String(last.current)); } catch {} };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach(e => window.addEventListener(e, touch, { passive: true }));
    const timer = window.setInterval(() => {
      let shared = last.current;
      try { shared = Math.max(shared, Number(localStorage.getItem(key)) || 0); } catch {}
      const idle = Date.now() - shared;
      if (idle >= limit) { window.clearInterval(timer); void action(); }
      else setWarning(idle >= limit - 60_000);
    }, 10_000);
    return () => { events.forEach(e => window.removeEventListener(e, touch)); window.clearInterval(timer); };
  }, [minutes, action]);
  if (!warning) return null;
  return <div role="alertdialog" aria-live="assertive" className="ops-idle-warning bh-no-print">
    <p className="text-sm font-medium">You will be signed out in under a minute for inactivity.</p>
    <button type="button" className="ops-button-primary" onClick={() => { last.current = Date.now(); setWarning(false); try { localStorage.setItem("bh-last-activity", String(last.current)); } catch {} }}>Stay signed in</button>
  </div>;
}
