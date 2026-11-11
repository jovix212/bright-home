"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { FEATURES } from "@/config/features";
import { APP_DESCRIPTOR } from "@/config/app";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  readWorkspaceMemory, rememberWorkspaceLocation, workspaceDestination,
  workspaceForLocation, workspaceNavigation, rememberReportsLocation, reportsDestination,
  type NavigationAccess, type NavigationItem, type Workspace, type WorkspaceMemory,
} from "@/lib/workspace-navigation";

export function Sidebar({
  userId, userName, userRole, appName, appInitials, logoutAction, settingsItems,
  canViewOutreach, canIssueMonthlyInvoices, canViewTeachers, canManageTeachers,
  canViewReports, teacherId, canViewOutstanding, canRecordPayments, canSendAnnouncements,
}: NavigationAccess & {
  settingsItems: NavigationItem[];
  userId: string;
  userName: string;
  appName: string;
  appInitials: string;
  logoutAction: () => Promise<void>;
}) {
  const [collapsed, setCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  // Until the browser reports its width, narrow screens keep the rail (CSS below), so
  // the open menu never flashes over the page on phones and tablets.
  const [ready, setReady] = useState(false);
  const [temporaryPin, setTemporaryPin] = useState<{ key: string; value: boolean } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [pendingWorkspace, setPendingWorkspace] = useState<Workspace>("students");
  const sidebarRef = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const router = useRouter();
  const access = useMemo(() => ({ userRole, canViewOutreach, canIssueMonthlyInvoices, canViewTeachers, canManageTeachers, canViewReports, teacherId, canViewOutstanding, canRecordPayments, canSendAnnouncements }), [userRole, canViewOutreach, canIssueMonthlyInvoices, canViewTeachers, canManageTeachers, canViewReports, teacherId, canViewOutstanding, canRecordPayments, canSendAnnouncements]);
  const menus = useMemo(() => workspaceNavigation(access, FEATURES), [access]);
  const [memory, setMemory] = useState<WorkspaceMemory>(() => readWorkspaceMemory(null, access, FEATURES));
  const memoryRef = useRef(memory);
  const storageKey = `bh-workspaces:v1:${userId}`;
  const pinKey = `bh-navigation:v1:${userId}`;
  const subscribeToPin = useCallback((notify: () => void) => {
    const onStorage = (event: StorageEvent) => { if (event.key === pinKey || event.key === null) notify(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("bh-navigation-change", notify);
    return () => { window.removeEventListener("storage", onStorage); window.removeEventListener("bh-navigation-change", notify); };
  }, [pinKey]);
  const storedPin = useSyncExternalStore(subscribeToPin, () => {
    // Labels stay open on wide screens unless someone chose the icon rail;
    // on tablets the rail keeps room for the page.
    try { const saved = localStorage.getItem(pinKey); return saved ? saved === "pinned" : window.matchMedia("(min-width: 1100px)").matches; } catch { return true; }
  }, () => true);
  const pinned = temporaryPin?.key === pinKey ? temporaryPin.value : storedPin;
  const desktopPinned = pinned && !isMobile;
  const routeWorkspace = workspaceForLocation(pathname);
  const availableMode = routeWorkspace && menus[routeWorkspace].length ? routeWorkspace : memory.workspace;
  // On phones the drawer's switch only changes which list is shown; picking a page is the navigation.
  // Remembered with the page it was chosen on, so it ends when the page changes or the drawer closes.
  const [browse, setBrowse] = useState<{ mode: Workspace; path: string } | null>(null);
  const workspace = isMobile && mobileOpen && browse?.path === pathname ? browse.mode : isPending ? pendingWorkspace : availableMode;
  const hasSwitch = menus.students.length > 0 && menus.teachers.length > 0;
  const [settle, setSettle] = useState<{ students: number; teachers: number } | null>(null);
  useEffect(() => {
    if (userRole === "TEACHER") return;
    let live = true;
    // Refresh the "to settle" counts after each page change; failures just hide them.
    fetch("/api/to-settle", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(v => { if (live && v) setSettle(v); }).catch(() => {});
    return () => { live = false; };
  }, [pathname, userRole]);
  const navigationOpen = isMobile ? mobileOpen : desktopPinned || !collapsed;
  const toggleLabel = isMobile ? mobileOpen ? "Close navigation" : "Open navigation" : desktopPinned ? "Collapse navigation" : "Toggle navigation";

  function setPinned(value: boolean) {
    try {
      localStorage.setItem(pinKey, value ? "pinned" : "rail");
      setTemporaryPin(null);
      window.dispatchEvent(new Event("bh-navigation-change"));
    } catch { setTemporaryPin({ key: pinKey, value }); }
  }

  useEffect(() => {
    let raw: string | null = null;
    try { raw = sessionStorage.getItem(storageKey); } catch { /* Storage is optional. */ }
    memoryRef.current = readWorkspaceMemory(raw, access, FEATURES);
    setMemory(memoryRef.current);
  }, [storageKey, access]);

  useEffect(() => {
    const previous = memoryRef.current;
    const routeMode = workspaceForLocation(pathname);
    const mode = routeMode && menus[routeMode].length ? routeMode : previous.workspace;
    const href = routeMode ? rememberWorkspaceLocation(`${pathname}${query ? `?${query}` : ""}`, routeMode, access, FEATURES) : null;
    const report = pathname === "/reports" ? rememberReportsLocation(`${pathname}${query ? `?${query}` : ""}`, access, FEATURES) : null;
    const next = { ...previous, workspace: mode, destinations: { ...previous.destinations, ...(href && routeMode ? { [routeMode]: href } : {}) }, ...(report ? { reports: report } : {}) };
    memoryRef.current = next;
    setMemory(next);
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Navigation still works without persistence. */ }
  }, [pathname, query, storageKey, access, menus]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => { setIsMobile(media.matches); setMobileOpen(false); setCollapsed(true); setReady(true); };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!navigationOpen || desktopPinned) return;
    const close = () => { setMobileOpen(false); setCollapsed(true); };
    function onOutsideClick(event: MouseEvent) {
      const sidebar = sidebarRef.current;
      // The phone top bar's Menu button toggles the drawer itself.
      if (event.target instanceof Element && event.target.closest(".bh-mobile-bar")) return;
      if (event.target instanceof Node && !sidebar?.contains(event.target)
        && (isMobile || event.detail === 0 || !sidebar?.matches(":hover"))) close();
    }
    function onKeyDown(event: KeyboardEvent) { if (event.key === "Escape") close(); }
    document.addEventListener("click", onOutsideClick, true);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("click", onOutsideClick, true); document.removeEventListener("keydown", onKeyDown); };
  }, [navigationOpen, isMobile, desktopPinned]);

  function expandNavigation() { if (isMobile) setMobileOpen(true); else setCollapsed(false); }
  function switchWorkspace(mode: Workspace) {
    if (!navigationOpen) { expandNavigation(); return; }
    if (mode === workspace || isPending) return;
    if (isMobile) { setBrowse({ mode, path: pathname }); return; }
    const target = workspaceDestination(mode, memoryRef.current, access, FEATURES, searchParams.get("month"));
    if (!target) return;
    setPendingWorkspace(mode);
    // Keep the shell mounted so the pill moves continuously while the new page loads.
    startTransition(() => router.push(target));
    // Leave the phone drawer open until the new menu is visible.
  }
  function navLink(item: NavigationItem, settings = false) {
    const path = item.href.split("?")[0];
    const view = searchParams.get("view");
    const active = settings ? pathname.startsWith("/settings/") || pathname === "/admin/users" || pathname.startsWith("/admin/users/")
      : path === "/" ? pathname === "/"
      : path.endsWith("/to-settle") ? pathname === path
      : item.href.includes("view=payments") ? pathname === "/invoices/monthly" && view === "payments"
      : path === "/invoices/monthly" ? pathname === path && view !== "payments"
      : path === "/students" ? pathname === path || (pathname.startsWith("/students/") && pathname !== "/students/to-settle")
      : path === "/reports" ? pathname === "/reports"
      : path === "/teachers" ? pathname === path || (pathname.startsWith("/teachers/") && !["/teachers/assignments", "/teachers/movement", "/teachers/to-settle"].includes(pathname))
      : path === "/invoices" ? pathname === path || (pathname.startsWith("/invoices/") && !pathname.startsWith("/invoices/monthly") && !pathname.startsWith("/invoices/outstanding"))
      : pathname === path || pathname.startsWith(`${path}/`);
    const month = searchParams.get("month");
    let href = path === "/reports" ? reportsDestination(memory, access, FEATURES, month) ?? item.href : item.href;
    if (month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && !path.endsWith("/to-settle") && (path.startsWith("/teachers") || path === "/invoices/monthly")) {
      const params = new URLSearchParams(item.href.split("?")[1]);
      params.set("month", month);
      href = `${path}?${params}`;
    }
    return <Link key={item.href} href={href} className="bh-sidebar-link" title={item.label} aria-label={item.label} aria-current={active ? "page" : undefined} onClick={() => setMobileOpen(false)}>
      <span className="bh-sidebar-link-icon" aria-hidden="true">{settings ? <SettingsIcon name={item.icon} active={active} /> : <NavIcon name={item.icon} active={active} />}</span>
      <span className="bh-sidebar-label">{item.label}</span>
      {path.endsWith("/to-settle") && settle && settle[path.startsWith("/teachers") ? "teachers" : "students"] > 0 && <span className="bh-sidebar-count bh-sidebar-label">{settle[path.startsWith("/teachers") ? "teachers" : "students"]}</span>}
    </Link>;
  }
  // The calendar's month tab: the centre's current month in Malaysian time.
  const monthParts = new Intl.DateTimeFormat("en-MY", { timeZone: "Asia/Kuala_Lumpur", month: "short", year: "numeric" }).formatToParts(new Date());
  const monthTab = { month: (monthParts.find(p => p.type === "month")?.value ?? "").replace("Sept", "Sep").toUpperCase(), year: monthParts.find(p => p.type === "year")?.value ?? "" };
  const section = (text: string) => <div className="bh-sidebar-section"><span>{text}</span></div>;

  return <div className="bh-sidebar-slot bh-no-print" data-pinned={desktopPinned} data-ready={ready || undefined}>
    {/* Phones: a top bar replaces the rail, and the menu opens as a drawer (CSS shows this below 768px). */}
    <div className="bh-mobile-bar">
      <div className="bh-mobile-bar-month" aria-hidden="true">{monthTab.month}</div>
      <div className="bh-mobile-bar-brand"><span className="bh-mobile-bar-initials" aria-hidden="true">{appInitials}</span><span className="bh-mobile-bar-name">{appName}</span></div>
      <button type="button" className="bh-mobile-bar-menu" aria-controls="bright-home-sidebar" aria-expanded={mobileOpen} onClick={() => setMobileOpen(open => !open)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">{mobileOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
        <span>{mobileOpen ? "Close" : "Menu"}</span>
      </button>
    </div>
    {mobileOpen && <div className="bh-mobile-backdrop" aria-hidden="true" />}
    <aside ref={sidebarRef} id="bright-home-sidebar" className="bh-sidebar" aria-label="Main navigation" data-collapsed={!navigationOpen} data-mobile-open={mobileOpen} data-workspace={workspace}
      onMouseEnter={() => { if (!isMobile && window.matchMedia("(hover: hover) and (pointer: fine)").matches) setCollapsed(false); }}
      onMouseLeave={() => { if (!isMobile && !desktopPinned && window.matchMedia("(hover: hover) and (pointer: fine)").matches) setCollapsed(true); }}
      onFocusCapture={event => { if (!isMobile && event.target instanceof HTMLElement && !event.target.closest(".bh-sidebar-brand-button") && event.target.matches(":focus-visible")) setCollapsed(false); }}
      onBlurCapture={event => {
        const keyboardFocus = event.target instanceof HTMLElement && event.target.matches(":focus-visible");
        if (!isMobile && !desktopPinned && !event.currentTarget.contains(event.relatedTarget) && (keyboardFocus || !event.currentTarget.matches(":hover"))) setCollapsed(true);
      }}>
      <div className="bh-month-tab" aria-hidden="true"><span>{monthTab.month}</span><span className="bh-sidebar-label">&nbsp;{monthTab.year}</span></div>
      <div className="bh-sidebar-brand">
        <button type="button" className="bh-sidebar-brand-button" aria-label={toggleLabel} title={toggleLabel} aria-controls="bright-home-navigation" aria-expanded={navigationOpen} onClick={event => {
          if (isMobile) setMobileOpen(open => !open);
          else if (desktopPinned) { setPinned(false); setCollapsed(true); }
          // A pointer enters (and expands) the rail before its click arrives.
          // Do not turn that same click into an unintended second toggle.
          else if (event.detail > 0 && window.matchMedia("(hover: hover) and (pointer: fine)").matches) setCollapsed(false);
          else setCollapsed(value => !value);
        }}><span>{appInitials}</span></button>
        <div className="bh-sidebar-label bh-sidebar-brand-copy"><div className="bh-sidebar-brand-name">{appName}</div><div className="bh-sidebar-descriptor">{APP_DESCRIPTOR}</div></div>
        <button type="button" className="bh-sidebar-pin" hidden={isMobile || !navigationOpen} aria-label={pinned ? "Unpin navigation" : "Pin navigation"} title={pinned ? "Unpin navigation" : "Pin navigation"} aria-pressed={pinned} onClick={() => { setPinned(!pinned); setCollapsed(false); }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 3h6M10 3v5l-4 4v3h12v-3l-4-4V3M12 15v7" /></svg>
        </button>
      </div>
      {hasSwitch && <div className="bh-workspace-switch" role="group" aria-label="Workspace" data-workspace={workspace}>
        <span className="bh-workspace-thumb" aria-hidden="true" />
        {(["students", "teachers"] as const).map(mode => <button key={mode} type="button" className="bh-workspace-button" data-workspace={mode} hidden={!navigationOpen && workspace !== mode} aria-label={`${mode === "students" ? "Students" : "Teachers"} workspace`} aria-pressed={workspace === mode} aria-controls="bright-home-workspace-navigation" disabled={isPending} title={!navigationOpen ? `Expand ${mode === "students" ? "Students" : "Teachers"} workspace navigation` : undefined} onClick={() => switchWorkspace(mode)}>
          <WorkspaceIcon mode={mode} /><span className="bh-workspace-label">{mode === "students" ? "Students" : "Teachers"}{settle && userRole !== "TEACHER" && <small className="bh-workspace-count">{settle[mode] ? <><b>{settle[mode]}</b> to settle</> : "All settled"}</small>}</span>
        </button>)}
      </div>}
      <nav id="bright-home-navigation" className="bh-sidebar-navigation">
        {/* A teacher's Today page is their home, so it leads the menu. */}
        {userRole === "TEACHER" && menus.shared.map(item => navLink(item))}
        {menus[workspace].length > 0 && <>
          {section(workspace === "students" ? "Student operations" : userRole === "TEACHER" ? "My teaching" : "Teacher management")}
          <div id="bright-home-workspace-navigation" className="bh-workspace-links" key={workspace} aria-label={`${workspace === "students" ? "Student" : "Teacher"} modules`} aria-busy={isPending}>{menus[workspace].map(item => navLink(item))}</div>
        </>}
        {userRole !== "TEACHER" && menus.shared.length > 0 && <>{section("Centre")}{menus.shared.map(item => navLink(item))}</>}
        {settingsItems.length > 0 && navLink({ href: settingsItems[0].href, label: "Settings", icon: "org" }, true)}
      </nav>
      <div className="bh-sidebar-theme"><ThemeToggle expanded={navigationOpen} /></div>
      <div className="bh-sidebar-user"><div className="bh-sidebar-avatar">{userName.charAt(0).toUpperCase()}</div><div className="bh-sidebar-label bh-sidebar-user-details"><div>{userName}</div><small>{userRole === "OWNER" ? "Super Admin" : userRole === "TEACHER" ? "Teacher" : "Staff"}</small></div><form action={logoutAction} className="bh-sidebar-label"><LogoutButton /></form></div>
      <span className="sr-only" role="status">{isPending ? "Opening workspace" : workspace === "students" ? "Student workspace" : "Teacher workspace"}</span>
    </aside>
  </div>;
}

function WorkspaceIcon({ mode }: { mode: Workspace }) {
  const p = { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  return mode === "students" ? <svg {...p}><path d="m2 10 10-5 10 5-10 5z"/><path d="M6 12v5c4 3 8 3 12 0v-5M22 10v6"/></svg> : <svg {...p}><path d="M4 3h16v13H4zM12 16v5m-5 0 5-5 5 5M2 3h20"/></svg>;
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
  if (name === "counter")
    return <svg {...p}><path d="M3 10h18v10H3z"/><path d="M5 10V6h14v4M9 15h6"/></svg>;
  if (name === "payments")
    return <svg {...p}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>;
  if (name === "unpaid")
    return <svg {...p}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>;
  if (name === "attendance")
    return <svg {...p}><rect x="4" y="5" width="16" height="16"/><path d="M4 10h16M9 3v4M15 3v4M9 15l2 2 4-4"/></svg>;
  if (name === "headcount")
    return <svg {...p}><circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0112 0v1M18 8v6M15 11h6"/></svg>;
  if (name === "month")
    return <svg {...p}><rect x="4" y="5" width="16" height="16"/><path d="M4 10h16M9 3v4M15 3v4M8 14h3M8 17h6"/></svg>;
  if (name === "wallet")
    return <svg {...p}><path d="M3 7h16v13H3z"/><path d="M3 7l12-4v4M15 13h2"/></svg>;
  if (name === "expense")
    return <svg {...p}><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>;
  if (name === "outreach")
    return <svg {...p}><path d="M3 11l18-5v12L3 14z"/><path d="M11.6 8.6l1.1 10.2a2 2 0 01-2 2.2H9a2 2 0 01-2-1.8L6.4 13"/></svg>;
  if (name === "teaching")
    return <WorkspaceIcon mode="teachers" />;
  if (name === "reports")
    return <svg {...p}><path d="M4 4v16h16M8 16v-4m4 4V8m4 8v-6"/></svg>;
  if (name === "announce")
    return <svg {...p}><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg>;
  if (name === "assignments")
    return <svg {...p}><path d="m3 6 2 2 3-4m3 3h10M3 13l2 2 3-4m3 3h10M3 20l2 2 3-4m3 3h10"/></svg>;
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
  if (name === "ledger")
    return <svg {...p}><path d="M4 4h12a4 4 0 014 4v12H8a4 4 0 01-4-4z"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>;
  if (name === "telegram")
    return <svg {...p}><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg>;
  // templates fallback
  return <svg {...p}><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 9v12"/></svg>;
}
