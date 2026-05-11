"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type IconName = "home" | "invoice" | "users" | "settings";

export function SidebarItem({
  href,
  label,
  icon,
  matchPrefix,
}: {
  href: string;
  label: string;
  icon: IconName;
  matchPrefix?: string;
}) {
  const pathname = usePathname();
  const active = matchPrefix ? pathname.startsWith(matchPrefix) : pathname === href;

  return (
    <Link
      href={href}
      className={`flex items-center h-9 px-2 rounded-md transition group/item ${
        active
          ? "bg-[var(--brand-soft)] text-[var(--brand-dark)]"
          : "text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--foreground)]"
      }`}
    >
      <span className="w-8 h-8 flex items-center justify-center shrink-0">
        <Icon name={icon} />
      </span>
      <span className="ml-1.5 text-[13px] font-medium opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-200 whitespace-nowrap">
        {label}
      </span>
    </Link>
  );
}

export function SettingsCog({ href, label }: { href: string; label: string }) {
  const pathname = usePathname();
  const active = pathname === href;
  return (
    <Link
      href={href}
      className={`block h-7 pl-10 pr-2 text-[12px] rounded-md transition flex items-center whitespace-nowrap ${
        active
          ? "text-[var(--brand-dark)] font-medium"
          : "text-[var(--muted-soft)] hover:text-[var(--foreground)]"
      }`}
    >
      {label}
    </Link>
  );
}

function Icon({ name }: { name: IconName }) {
  const props = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  if (name === "home") {
    return (
      <svg {...props}>
        <path d="M3 12l9-9 9 9" />
        <path d="M5 10v10a1 1 0 001 1h3v-6h6v6h3a1 1 0 001-1V10" />
      </svg>
    );
  }
  if (name === "invoice") {
    return (
      <svg {...props}>
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="9" y1="13" x2="15" y2="13" />
        <line x1="9" y1="17" x2="13" y2="17" />
      </svg>
    );
  }
  if (name === "users") {
    return (
      <svg {...props}>
        <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 00-3-3.87" />
        <path d="M16 3.13a4 4 0 010 7.75" />
      </svg>
    );
  }
  // settings
  return (
    <svg {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33h0a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51h0a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v0a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
    </svg>
  );
}
