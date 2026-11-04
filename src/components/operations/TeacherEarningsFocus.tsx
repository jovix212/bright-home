"use client";

import { useEffect } from "react";

/** Restore the teacher row in the visible desktop or mobile composition. */
export function TeacherEarningsFocus({ month }: { month?: string }) {
  useEffect(() => {
    function restore() {
      if (/^#earnings-[A-Za-z0-9_-]{1,128}$/.test(window.location.hash)) {
        const id = window.location.hash.slice("#earnings-".length);
        const target = [...document.querySelectorAll<HTMLElement>("[data-earnings-teacher]")]
          .find(element => element.dataset.earningsTeacher === id && element.getClientRects().length > 0);
        if (target) {
          if (target instanceof HTMLDetailsElement) target.open = true;
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: "center", inline: "nearest" });
        }
      }
      const panel = document.querySelector<HTMLElement>("[data-earnings-matrix]");
      if (!month || !panel?.getClientRects().length) return;
      const header = [...panel.querySelectorAll<HTMLElement>("[data-earnings-month]")].find(element => element.dataset.earningsMonth === month);
      if (!header) return;
      const teacherWidth = panel.querySelector("th")?.getBoundingClientRect().width ?? 0;
      panel.scrollLeft += header.getBoundingClientRect().left - panel.getBoundingClientRect().left - teacherWidth;
    }
    restore();
    window.addEventListener("hashchange", restore);
    return () => window.removeEventListener("hashchange", restore);
  }, [month]);
  return null;
}
