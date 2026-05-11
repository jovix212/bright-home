"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const mainNav = [
  { href: "/",         label: "Today",    icon: "home"    },
  { href: "/invoices", label: "Invoices", icon: "invoice" },
  { href: "/students", label: "Students", icon: "users"   },
];

const settingsNav = [
  { href: "/settings/org",       label: "Organisation", icon: "org"      },
  { href: "/settings/presets",   label: "Line Items",   icon: "listitems" },
  { href: "/settings/templates", label: "Templates",    icon: "templates" },
];

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto overflow-x-hidden">
      {mainNav.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 h-9 px-2.5 rounded-md text-[13px] font-medium transition-colors ${
              active
                ? "bg-[var(--brand-soft)] text-[var(--brand-dark)]"
                : "text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--foreground)]"
            }`}
          >
            {/* Icon — always visible, shrink-0 so it never squishes */}
            <span className="shrink-0">
              <NavIcon name={item.icon} active={active} />
            </span>
            {/* Label — fades in when the parent sidebar group is hovered */}
            <span className="whitespace-nowrap overflow-hidden opacity-0 group-hover/sidebar:opacity-100
                             transition-opacity duration-150">
              {item.label}
            </span>
          </Link>
        );
      })}

      {/* Divider */}
      <div className="h-px bg-[var(--border)] mx-1 my-2" />

      {/* Settings label — fades in */}
      <div className="px-2.5 pb-1 overflow-hidden">
        <p className="text-[10px] uppercase tracking-widest text-[var(--muted-soft)] font-semibold
                      opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-150 whitespace-nowrap">
          Settings
        </p>
      </div>

      {settingsNav.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 h-9 px-2.5 rounded-md text-[13px] font-medium transition-colors ${
              active
                ? "bg-[var(--brand-soft)] text-[var(--brand-dark)]"
                : "text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--foreground)]"
            }`}
          >
            <span className="shrink-0">
              <SettingsIcon name={item.icon} active={active} />
            </span>
            <span className="whitespace-nowrap overflow-hidden opacity-0 group-hover/sidebar:opacity-100
                             transition-opacity duration-150">
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

function SettingsIcon({ name, active }: { name: string; active: boolean }) {
  const color = active ? "var(--brand-dark)" : "currentColor";
  const p = {
    width: 16, height: 16, viewBox: "0 0 24 24", fill: "none",
    stroke: color, strokeWidth: 2,
    strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
  };
  // Organisation → building
  if (name === "org")
    return (
      <svg {...p}>
        <path d="M3 21h18" />
        <path d="M5 21V7l7-4 7 4v14" />
        <path d="M9 21v-4h6v4" />
        <rect x="10" y="10" width="1.5" height="2" rx="0.5" fill={color} stroke="none" />
        <rect x="12.5" y="10" width="1.5" height="2" rx="0.5" fill={color} stroke="none" />
      </svg>
    );
  // Line Items → list with lines
  if (name === "listitems")
    return (
      <svg {...p}>
        <line x1="8" y1="6" x2="21" y2="6" />
        <line x1="8" y1="12" x2="21" y2="12" />
        <line x1="8" y1="18" x2="21" y2="18" />
        <line x1="3" y1="6" x2="3.01" y2="6" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="3" y1="12" x2="3.01" y2="12" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="3" y1="18" x2="3.01" y2="18" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  // Templates → layout grid
  return (
    <svg {...p}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18" />
      <path d="M9 9v12" />
    </svg>
  );
}

function NavIcon({ name, active }: { name: string; active: boolean }) {
  const color = active ? "var(--brand-dark)" : "currentColor";
  const p = {
    width: 16, height: 16, viewBox: "0 0 24 24", fill: "none",
    stroke: color, strokeWidth: 2,
    strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
  };
  if (name === "home")
    return (
      <svg {...p}>
        <path d="M3 12l9-9 9 9" />
        <path d="M5 10v10a1 1 0 001 1h3v-6h6v6h3a1 1 0 001-1V10" />
      </svg>
    );
  if (name === "invoice")
    return (
      <svg {...p}>
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="9" y1="13" x2="15" y2="13" />
        <line x1="9" y1="17" x2="13" y2="17" />
      </svg>
    );
  return (
    <svg {...p}>
      <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 00-3-3.87" />
      <path d="M16 3.13a4 4 0 010 7.75" />
    </svg>
  );
}
