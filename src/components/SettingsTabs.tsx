"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FEATURES, type ModuleKey } from "@/config/features";

const tabs = ([
  { href: "/settings/org", label: "Organisation" },
  { href: "/settings/presets", label: "Line Items", feature: "invoicing" },
  { href: "/settings/subject-fees", label: "Subject fees", feature: "tuitionBilling" },
  { href: "/settings/preview", label: "Document Preview", feature: "invoicing" },
] as { href: string; label: string; feature?: ModuleKey }[]).filter(
  (tab) => !tab.feature || FEATURES[tab.feature],
);

export function SettingsTabs() {
  const pathname = usePathname();
  return (
    <div className="flex gap-1 px-10 mb-6 max-w-5xl mx-auto">
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`px-3.5 py-1.5 rounded-full text-[13px] transition ${
              active
                ? "bg-[var(--foreground)] text-white"
                : "text-[var(--muted)] hover:bg-[var(--surface-soft)]"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
