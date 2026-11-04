"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { ReportSectionId, ReportSectionLink } from "@/lib/report-navigation";

export function ReportNavigation({ items, active, currentHref }: { items: ReportSectionLink[]; active: ReportSectionId; currentHref: string }) {
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = rail.current;
    if (!nav) return;
    function revealSelected() {
      const selected = nav!.querySelector<HTMLElement>('[aria-current="page"]');
      if (!selected) return;
      const bounds = nav!.getBoundingClientRect(), item = selected.getBoundingClientRect();
      // Scroll this rail only; scrollIntoView would also move the page vertically.
      if (item.left < bounds.left) nav!.scrollLeft -= bounds.left - item.left;
      else if (item.right > bounds.right) nav!.scrollLeft += item.right - bounds.right;
    }
    revealSelected();
    const observer = new ResizeObserver(revealSelected);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [active]);

  return <nav ref={rail} className="ops-tabs bh-no-print" aria-label="Report sections">
    {items.map(item => <Link key={item.id} className="ops-tab" aria-current={item.id === active ? "page" : undefined} href={item.id === active ? currentHref : item.href}>{item.label}</Link>)}
  </nav>;
}
