"use client";

import { useEffect } from "react";

const PHONE = "@media screen and (max-width: 767px)";

/** A selector that finds this exact element by its position from <body>. */
function pathTo(element: Element): string {
  const steps: string[] = [];
  let node: Element | null = element;
  while (node && node !== document.body) {
    const parent: Element | null = node.parentElement;
    if (!parent) break;
    steps.unshift(`${node.tagName.toLowerCase()}:nth-child(${[...parent.children].indexOf(node) + 1})`);
    node = parent;
  }
  return `body > ${steps.join(" > ")}`;
}

const quote = (text: string) => `"${text.replace(/["\\\n]/g, " ")}"`;

/**
 * Phones show `.ops-table-stack` tables as cards (see globals.css). Each card
 * needs its column names, so this writes one small stylesheet that labels every
 * column from the table's own headers, picks the title column and lets long
 * columns take the full card width. It never changes the table elements, so it
 * cannot disturb React, and wider screens and print are untouched. Pages can
 * still set data-label, data-card-title or data-card-aside on a cell.
 */
export function TableCardLabels() {
  useEffect(() => {
    const style = document.createElement("style");
    style.dataset.tableCardLabels = "";
    document.head.appendChild(style);
    let queued = false;
    // Remembered here, not on the element, so React's markup is never touched.
    const shown = new WeakMap<HTMLElement, HTMLElement>();
    const build = () => {
      queued = false;
      const rules: string[] = [];
      for (const table of document.querySelectorAll<HTMLTableElement>("table.ops-table-stack")) {
        const names: string[] = [];
        for (const th of table.querySelectorAll<HTMLTableCellElement>("thead tr:last-child > th")) {
          const text = (th.textContent ?? "").replace(/\s+/g, " ").trim();
          for (let i = 0; i < Math.max(1, th.colSpan); i++) names.push(text);
        }
        const rows = [...table.querySelectorAll<HTMLTableRowElement>(":scope > tbody > tr, :scope > tfoot > tr")].filter(row => [...row.cells].every(cell => cell.colSpan === 1));
        const sample = rows[0];
        if (!sample) continue;
        const cells = [...sample.cells];
        const explicitTitle = cells.findIndex(cell => cell.hasAttribute("data-card-title"));
        const title = explicitTitle >= 0 ? explicitTitle : cells.findIndex(cell => !cell.classList.contains("ops-check-cell"));
        const base = pathTo(table);
        // Two-line rows: the title (and key figure) on line 1, every other value joined by " · " on line 2.
        if (table.classList.contains("ops-table-rows")) {
          const row = `${base} > tbody > tr`;
          const details: number[] = [];
          for (let index = 0; index < cells.length; index++) {
            const cell = `${row} > :nth-child(${index + 1})`;
            if (cells[index].classList.contains("ops-check-cell")) continue;
            if (index === title) { rules.push(`${cell}:not([data-card-aside]) { order: 0; flex: 1 1 auto; font-size: 15px; font-weight: 600; }`); continue; }
            if (cells[index].hasAttribute("data-card-aside")) continue;
            rules.push(`${cell}:not([data-card-aside]) { order: 3; font-size: 13px; color: var(--muted); }`);
            // A cell holding a button sits on its own line, so it needs no separator.
            if (cells[index].querySelector(".ops-button-primary, .ops-button-secondary")) { rules.push(`${cell} { flex-basis: 100%; }`); continue; }
            details.push(index);
          }
          // Each value is its own box, so a separator in front of it would start a wrapped line
          // and lose its space. Instead the dot ends the value before it (with non-breaking
          // spaces), and only when a later value in this row is actually shown.
          const shown = ":not(:empty):not([data-card-hide])";
          details.forEach((index, at) => {
            const later = details.slice(at + 1).map(i => `:nth-child(${i + 1})`);
            if (!later.length) return;
            rules.push(`${row} > :nth-child(${index + 1})${shown}:has(~ :is(${later.join(", ")})${shown})::after { content: "\\00a0·\\00a0"; display: inline; font-size: inherit; font-weight: inherit; color: inherit; }`);
          });
          continue;
        }
        for (const part of ["tbody", "tfoot"]) {
          const row = `${base} > ${part} > tr`;
          for (let index = 0; index < cells.length; index++) {
            const cell = `${row} > :nth-child(${index + 1})`;
            if (cells[index].classList.contains("ops-check-cell")) continue;
            if (index === title) {
              rules.push(`${cell} { grid-column: 1 / -1; font-size: 15px; }`, `${row}:has(> [data-card-aside]) > :nth-child(${index + 1}) { grid-column: 1; grid-row: 1; }`);
              continue;
            }
            const name = names[index] ?? "";
            const long = rows.some(r => (r.cells[index]?.textContent ?? "").trim().length > 36);
            if (!name || long) rules.push(`${cell}:not([data-card-aside]) { grid-column: 1 / -1; }`);
            if (name) rules.push(`${cell}:not([data-label]):not([data-card-aside]):not([data-card-title])::before { content: ${quote(name)}; display: block; margin-bottom: 2px; font-size: 12px; font-weight: 500; color: var(--muted); }`);
            // The key figure beside the title still says what it is ("Commission", "Owes").
            if (name) rules.push(`${cell}[data-card-aside]::before { content: ${quote(name)}; display: block; font-size: 11px; font-weight: 500; color: var(--muted); }`);
          }
        }
      }
      const css = rules.length ? `${PHONE} {\n${rules.join("\n")}\n}` : "";
      if (style.textContent !== css) style.textContent = css;
      // A tab strip wider than the screen scrolls; keep the selected tab in view.
      for (const strip of document.querySelectorAll<HTMLElement>(".ops-tabs")) {
        const current = strip.querySelector<HTMLElement>('[aria-current="page"], [aria-current="step"], [aria-current="true"]');
        if (!current || strip.scrollWidth <= strip.clientWidth || shown.get(strip) === current) continue;
        strip.scrollLeft = current.offsetLeft - strip.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
        shown.set(strip, current);
      }
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(build); } };
    build();
    const observer = new MutationObserver(queue);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => { observer.disconnect(); style.remove(); };
  }, []);
  return null;
}
