"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { FEATURES, type ModuleKey } from "@/config/features";
import { APP_DESCRIPTOR } from "@/config/app";
import { ThemeToggle } from "@/components/ThemeToggle";

// ── Nav data ────────────────────────────────────────────────────────────────
// `feature` ties a nav entry to its module flag; entries without one are
// Foundation and always render.

const mainNav = ([
  { href: "/",         label: "Today",    icon: "home"                          },
  { href: "/invoices", label: "Invoices", icon: "invoice", feature: "invoicing" },
  { href: "/students", label: "Students", icon: "users",   feature: "students"  },
  { href: "/expenses", label: "Expenses", icon: "expense", feature: "expenses"  },
  { href: "/outreach", label: "Outreach", icon: "outreach", feature: "outreach" },
] as { href: string; label: string; icon: string; feature?: ModuleKey }[]).filter(
  (item) => !item.feature || FEATURES[item.feature],
);

const settingsNav = ([
  { href: "/settings/org",                label: "Organisation",       icon: "org"                             },
  { href: "/settings/subject-fees", label: "Subject fees", icon: "listitems", feature: "tuitionBilling" },
  { href: "/settings/presets",            label: "Line Items",         icon: "listitems", feature: "invoicing" },
  { href: "/settings/expense-categories", label: "Expense Categories", icon: "tags",      feature: "expenses"  },
  { href: "/settings/outreach-lists",     label: "Outreach Lists",     icon: "outreach",  feature: "outreach"  },
  { href: "/settings/preview",            label: "Document Preview",   icon: "templates", feature: "invoicing" },
] as { href: string; label: string; icon: string; feature?: ModuleKey }[]).filter(
  (item) => !item.feature || FEATURES[item.feature],
);

const adminNav = [
  { href: "/admin/users", label: "Users", icon: "usermgmt" },
];

// ── Main component ───────────────────────────────────────────────────────────

export function Sidebar({
  userName,
  userRole,
  appName,
  appInitials,
  logoutAction,
  canViewOutreach,
}: {
  userName: string;
  userRole: string;
  appName: string;
  appInitials: string;
  logoutAction: () => Promise<void>;
  canViewOutreach: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const pathname = usePathname();

  const isOwner = userRole === "OWNER";

  const label = (text: string) => (
    <span
      style={{
        opacity: expanded ? 1 : 0,
        transition: "opacity 0.15s ease",
        whiteSpace: "nowrap",
        overflow: "hidden",
      }}
    >
      {text}
    </span>
  );

  const navLink = (item: { href: string; label: string; icon: string }, isSettings = false) => {
    const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          height: 36,
          padding: "0 10px",
          borderRadius: 8,
          fontSize: 13,
          fontWeight: 500,
          textDecoration: "none",
          marginBottom: 2,
          background: active ? "var(--brand-soft)" : "transparent",
          color: active ? "var(--brand-dark)" : "var(--muted)",
          transition: "background 0.12s, color 0.12s",
        }}
      >
        <span style={{ flexShrink: 0, display: "flex" }}>
          {isSettings ? <SettingsIcon name={item.icon} active={active} /> : <NavIcon name={item.icon} active={active} />}
        </span>
        {label(item.label)}
      </Link>
    );
  };

  return (
    <aside
      style={{
        width: expanded ? 220 : 56,
        transition: "width 0.2s ease",
        flexShrink: 0,
        height: "100vh",
        position: "sticky",
        top: 0,
        display: "flex",
        flexDirection: "column",
        background: "var(--surface)",
        borderRight: "1px solid var(--border)",
        zIndex: 10,
        overflow: "hidden",
      }}
      className="bh-no-print"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
    >
      {/* ── Brand ── */}
      <div style={{
        height: 56,
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "0 12px",
        borderBottom: "1px solid var(--border)",
        flexShrink: 0,
      }}>
        <div style={{
          height: 32, width: 32, borderRadius: 8,
          background: "var(--brand)",
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "white", fontWeight: 700, fontSize: 12, flexShrink: 0,
        }}>
          {appInitials}
        </div>
        <div style={{ opacity: expanded ? 1 : 0, transition: "opacity 0.15s ease", overflow: "hidden" }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--foreground)", whiteSpace: "nowrap", lineHeight: 1.2 }}>
            {appName}
          </div>
          <div style={{ fontSize: 10, color: "var(--muted-soft)", whiteSpace: "nowrap", lineHeight: 1.2 }}>
            {APP_DESCRIPTOR}
          </div>
        </div>
      </div>

      {/* ── Nav ── */}
      <nav style={{ flex: 1, padding: "12px 8px 8px", overflowY: "auto", overflowX: "hidden" }}>
        {/* Main nav */}
        {mainNav.filter((item) => (userRole !== "TEACHER" || ["/", "/students", "/invoices"].includes(item.href)) && (item.feature !== "outreach" || canViewOutreach)).map((item) => navLink(item))}

        {/* Divider */}
        <div style={{ height: 1, background: "var(--border)", margin: "8px 4px" }} />

        {/* Settings heading */}
        <div style={{
          padding: "0 10px 4px",
          opacity: expanded ? 1 : 0,
          transition: "opacity 0.15s ease",
        }}>
          <span style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--muted-soft)", fontWeight: 600 }}>
            Settings
          </span>
        </div>

        {/* Settings nav */}
        {settingsNav.filter((item) => userRole !== "TEACHER" && (item.feature !== "outreach" || canViewOutreach)).map((item) => navLink(item, true))}

        {/* Admin section — owners only */}
        {isOwner && (
          <>
            <div style={{ height: 1, background: "var(--border)", margin: "8px 4px" }} />
            <div style={{
              padding: "0 10px 4px",
              opacity: expanded ? 1 : 0,
              transition: "opacity 0.15s ease",
            }}>
              <span style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--muted-soft)", fontWeight: 600 }}>
                Admin
              </span>
            </div>
            {adminNav.map((item) => navLink(item, true))}
          </>
        )}
      </nav>

      {/* ── Theme toggle ── */}
      <div style={{ borderTop: "1px solid var(--border)", padding: "8px" }}>
        <ThemeToggle expanded={expanded} />
      </div>

      {/* ── User footer ── */}
      <div style={{
        borderTop: "1px solid var(--border)",
        padding: "12px 8px",
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        gap: 10,
      }}>
        {/* Avatar */}
        <div style={{
          height: 28, width: 28, borderRadius: "50%",
          background: "var(--surface-soft)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 11, fontWeight: 600, color: "var(--foreground)", flexShrink: 0,
        }}>
          {userName.charAt(0).toUpperCase()}
        </div>
        {/* Name + role */}
        <div style={{
          flex: 1, minWidth: 0,
          opacity: expanded ? 1 : 0,
          transition: "opacity 0.15s ease",
          overflow: "hidden",
        }}>
          <div style={{ fontSize: 12, fontWeight: 500, color: "var(--foreground)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {userName}
          </div>
          <div style={{ fontSize: 10, color: "var(--muted-soft)", whiteSpace: "nowrap" }}>
            {userRole === "OWNER" ? "Owner" : userRole === "TEACHER" ? "Teacher" : "Staff"}
          </div>
        </div>
        {/* Logout */}
        <form action={logoutAction} style={{ opacity: expanded ? 1 : 0, transition: "opacity 0.15s ease", flexShrink: 0 }}>
          <LogoutButton />
        </form>
      </div>
    </aside>
  );
}

// ── Logout button ────────────────────────────────────────────────────────────

function LogoutButton() {
  return (
    <button
      title="Sign out"
      style={{ background: "none", border: "none", cursor: "pointer", padding: 4, borderRadius: 4, color: "var(--muted-soft)", display: "flex" }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </svg>
    </button>
  );
}

// ── Icons ────────────────────────────────────────────────────────────────────

function NavIcon({ name, active }: { name: string; active: boolean }) {
  const color = active ? "var(--brand-dark)" : "currentColor";
  const p = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: color, strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "home")
    return <svg {...p}><path d="M3 12l9-9 9 9"/><path d="M5 10v10a1 1 0 001 1h3v-6h6v6h3a1 1 0 001-1V10"/></svg>;
  if (name === "invoice")
    return <svg {...p}><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>;
  if (name === "expense")
    return <svg {...p}><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>;
  if (name === "outreach")
    return <svg {...p}><path d="M3 11l18-5v12L3 14z"/><path d="M11.6 8.6l1.1 10.2a2 2 0 01-2 2.2H9a2 2 0 01-2-1.8L6.4 13"/></svg>;
  // users fallback
  return <svg {...p}><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>;
}

function SettingsIcon({ name, active }: { name: string; active: boolean }) {
  const color = active ? "var(--brand-dark)" : "currentColor";
  const p = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: color, strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "org")
    return <svg {...p}><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-4h6v4"/></svg>;
  if (name === "listitems")
    return <svg {...p}><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3" cy="6" r="1" fill={color} stroke="none"/><circle cx="3" cy="12" r="1" fill={color} stroke="none"/><circle cx="3" cy="18" r="1" fill={color} stroke="none"/></svg>;
  if (name === "tags")
    return <svg {...p}><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>;
  if (name === "outreach")
    return <svg {...p}><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/><circle cx="18" cy="18" r="2"/></svg>;
  if (name === "usermgmt")
    return <svg {...p}><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>;
  // templates fallback
  return <svg {...p}><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 9v12"/></svg>;
}
