"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavigationItem } from "@/lib/workspace-navigation";

export function SettingsTabs({ items }: { items: NavigationItem[] }) {
  const pathname = usePathname();
  if (!items.length) return null;
  return (
    <nav aria-label="Settings categories" className="ops-frame ops-tabs mb-6">
      {items.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className="ops-tab"
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
