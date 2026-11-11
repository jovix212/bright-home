/** Presentation only. Route/action permissions remain enforced on the server. */
import { safeReturnLocation, safeEarningsReturnLocation } from "./return-location";

export type Workspace = "students" | "teachers";
export type NavigationItem = { href: string; label: string; icon: string };
export type NavigationAccess = {
  userRole: string;
  canIssueMonthlyInvoices: boolean;
  canViewTeachers: boolean;
  canManageTeachers: boolean;
  canViewReports: boolean;
  canViewOutreach: boolean;
  canViewOutstanding?: boolean;
  canRecordPayments?: boolean;
  canSendAnnouncements?: boolean;
  teacherId?: string;
};
export type NavigationFeatures = {
  students: boolean; invoicing: boolean; tuitionBilling: boolean;
  teachers: boolean; reports: boolean; expenses: boolean; outreach: boolean;
  announcements?: boolean;
  accounting?: boolean;
};
export type WorkspaceMemory = {
  workspace: Workspace;
  destinations: Partial<Record<Workspace, string>>;
  reports?: string;
};

const within = (path: string, root: string) => path === root || path.startsWith(`${root}/`);
const validMonth = (month: string | null | undefined): month is string => Boolean(month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month));

export function workspaceForLocation(pathname: string): Workspace | null {
  if (within(pathname, "/teachers") || within(pathname, "/attendance")) return "teachers";
  if (["/counter", "/students", "/invoices", "/payments"].some(root => within(pathname, root))) return "students";
  return null;
}

export function workspaceNavigation(access: NavigationAccess, features: NavigationFeatures) {
  const students: NavigationItem[] = [], teachers: NavigationItem[] = [];
  const teacher = access.userRole === "TEACHER";
  // Front-desk staff land on the Counter; each workspace also has its "To settle" page.
  if (access.canRecordPayments && !teacher) students.push({ href: "/counter", label: "Counter", icon: "counter" });
  if (features.students && !teacher) students.push({ href: "/students/to-settle", label: "To settle", icon: "home" });
  // Teachers open student records only through billing access; without it the list would be empty.
  const teacherBilling = !teacher || (features.tuitionBilling && access.canIssueMonthlyInvoices);
  if (features.students && teacherBilling) students.push({ href: "/students", label: "Students", icon: "users" });
  if (features.tuitionBilling && access.canIssueMonthlyInvoices) students.push({ href: "/invoices/monthly", label: "Monthly billing", icon: "invoice" });
  if (access.canRecordPayments && !teacher) students.push({ href: "/invoices/monthly?view=payments", label: "Payments", icon: "payments" });
  if (features.invoicing && access.canViewOutstanding) students.push({ href: "/invoices/outstanding", label: teacher ? "Unpaid months" : "Unpaid fees", icon: "unpaid" });
  // Documents stay one tab away inside billing; list them only when billing is not available.
  if (features.invoicing && teacherBilling) students.push({ href: "/invoices", label: "Invoices & receipts", icon: "invoice" });
  if (features.teachers && access.canViewTeachers) {
    if (!teacher) teachers.push({ href: "/teachers/to-settle", label: "To settle", icon: "home" });
    teachers.push({ href: teacher && access.teacherId ? `/teachers/${encodeURIComponent(access.teacherId)}` : "/teachers", label: teacher ? "My teaching & pay" : "Teachers & pay", icon: "teaching" });
    if (teacher) teachers.push({ href: "/teachers/pay", label: "My monthly pay", icon: "invoice" });
    // Teachers keep their established order; staff see attendance before headcount.
    const attendance = { href: "/attendance", label: teacher ? "My classes & attendance" : "Attendance", icon: "attendance" };
    const headcount = { href: "/teachers/movement", label: teacher ? "My student headcount" : "Student headcount", icon: "headcount" };
    teachers.push(...(teacher ? [headcount, attendance] : [attendance, headcount]));
    if (access.canManageTeachers && !teacher) teachers.push({ href: "/teachers/assignments", label: "Teaching assignments", icon: "assignments" });
  }
  const shared: NavigationItem[] = teacher ? [{ href: "/", label: "Today", icon: "home" }] : [];
  // Centre reports are independent of both operational workspaces/profile access.
  if (features.tuitionBilling && access.canViewReports && !teacher) shared.push({ href: "/month", label: "Month-end", icon: "month" });
  if (features.reports && access.canViewReports && !teacher) shared.push({ href: "/reports", label: "Reports", icon: "reports" });
  if (features.expenses && !teacher) shared.push({ href: "/expenses", label: "Expenses", icon: "wallet" });
  if (features.outreach && access.canViewOutreach && !teacher) shared.push({ href: "/outreach", label: "Outreach", icon: "outreach" });
  if (features.announcements && access.canSendAnnouncements && !teacher) shared.push({ href: "/announcements", label: "Announcements", icon: "announce" });
  return { students, teachers, shared };
}

/** Remember views/filters, never creation forms, exports, or arbitrary URLs. */
export function rememberWorkspaceLocation(href: string, workspace: Workspace, access: NavigationAccess, features: NavigationFeatures): string | null {
  if (!href.startsWith("/") || href.startsWith("//") || href.includes("\\") || href.length > 2048) return null;
  const url = new URL(href, "https://workspace.invalid");
  const path = url.pathname;
  if (workspaceForLocation(path) !== workspace) return null;
  if (/\/(new|edit|print)(\/|$)/.test(path)) return null;
  let allowed = false;
  if (workspace === "students") {
    allowed ||= within(path, "/invoices/monthly")
      ? path === "/invoices/monthly" && features.tuitionBilling && access.canIssueMonthlyInvoices
      : (features.invoicing && /^\/invoices(?:\/[^/]+)?$/.test(path)) || (features.students && /^\/students(?:\/[^/]+)?$/.test(path));
  } else if (features.teachers && access.canViewTeachers) {
    allowed ||= path === "/teachers/pay" || path === "/teachers/movement" ? true : path === "/teachers/assignments" ? access.canManageTeachers && access.userRole !== "TEACHER"
      : access.userRole === "TEACHER" ? Boolean(access.teacherId && path === `/teachers/${encodeURIComponent(access.teacherId)}`)
      : /^\/teachers(?:\/[^/]+)?$/.test(path);
  }
  if (!allowed) return null;
  if (path === "/teachers/pay" && access.userRole === "TEACHER" && url.searchParams.has("teacherId") && url.searchParams.get("teacherId") !== access.teacherId) return null;
  if (access.userRole === "TEACHER" && ["setup", "details", "access"].includes(url.searchParams.get("tab") ?? "")) return null;
  const clean = new URLSearchParams();
  for (const key of ["month", "window", "kind", "section", "view", "year", "subjectId", "level", "teacherId", "tab", "plan", "q", "page", "status"]) {
    const value = url.searchParams.get(key);
    if (value && value.length <= 160 && (key !== "month" || validMonth(value))
      && (key !== "view" || ["month", "year"].includes(value))
      && (key !== "year" || /^(?:19|[2-9]\d)\d{2}$/.test(value))
      && (key !== "section" || ["students", "trend", "earnings", "collections", "basis", "profile", "rules", "assignments"].includes(value))) clean.set(key, value);
  }
  return path + (clean.size ? `?${clean}` : "");
}

/** Shared report preferences never select an authorization scope or a workspace. */
export function rememberReportsLocation(href: string, access: NavigationAccess, features: NavigationFeatures): string | null {
  if (!features.reports || !access.canViewReports || access.userRole === "TEACHER") return null;
  const safe = safeReturnLocation(href);
  if (!safe) return null;
  const url = new URL(safe, "https://workspace.invalid");
  if (url.pathname !== "/reports") return null;
  if (url.searchParams.get("section") === "earnings") return features.teachers ? safeEarningsReturnLocation(safe) : null;
  const kind = url.searchParams.get("kind") ?? "overview";
  if (!["enrolment", "teachers"].includes(kind)
    && ["subjectId", "level", "teacherId"].some(key => url.searchParams.has(key))) return null;
  return safe;
}

export function readWorkspaceMemory(raw: string | null, access: NavigationAccess, features: NavigationFeatures): WorkspaceMemory {
  const menu = workspaceNavigation(access, features);
  // Teachers start in their own teaching workspace; staff start with students.
  const prefer: Workspace = access.userRole === "TEACHER" && menu.teachers.length ? "teachers" : "students";
  const result: WorkspaceMemory = { workspace: menu[prefer].length ? prefer : prefer === "students" ? "teachers" : "students", destinations: {} };
  try {
    const value = raw && raw.length < 8192 ? JSON.parse(raw) : null;
    if (!value || typeof value !== "object") return result;
    if ((value.workspace === "students" || value.workspace === "teachers") && menu[value.workspace as Workspace].length) result.workspace = value.workspace;
    for (const mode of ["students", "teachers"] as const) {
      const saved = value.destinations?.[mode];
      if (typeof saved === "string") {
        const safe = rememberWorkspaceLocation(saved, mode, access, features);
        if (safe) result.destinations[mode] = safe;
      }
    }
    if (typeof value.reports === "string") {
      const safe = rememberReportsLocation(value.reports, access, features);
      if (safe) result.reports = safe;
    }
  } catch { /* Missing/blocked/stale browser storage must not block navigation. */ }
  return result;
}

export function reportsDestination(memory: WorkspaceMemory, access: NavigationAccess, features: NavigationFeatures, month?: string | null): string | null {
  const saved = memory.reports && rememberReportsLocation(memory.reports, access, features);
  if (saved) return saved;
  if (!rememberReportsLocation("/reports", access, features)) return null;
  return validMonth(month) ? `/reports?month=${month}` : "/reports";
}

export function workspaceDestination(mode: Workspace, memory: WorkspaceMemory, access: NavigationAccess, features: NavigationFeatures, month?: string | null): string | null {
  const remembered = memory.destinations[mode];
  if (remembered) {
    const safe = rememberWorkspaceLocation(remembered, mode, access, features);
    if (safe) return safe;
  }
  const first = workspaceNavigation(access, features)[mode][0]?.href;
  if (!first) return null;
  // "To settle" chooses its own period (teacher pay settles last month).
  if (!validMonth(month) || first.endsWith("/to-settle")) return first;
  const [path, query] = first.split("?");
  const params = new URLSearchParams(query);
  params.set("month", month);
  return `${path}?${params}`;
}
