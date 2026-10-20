/** Presentation only. Route/action permissions remain enforced on the server. */
export type Workspace = "students" | "teachers";
export type NavigationItem = { href: string; label: string; icon: string };
export type NavigationAccess = {
  userRole: string;
  canIssueMonthlyInvoices: boolean;
  canViewTeachers: boolean;
  canManageTeachers: boolean;
  canViewReports: boolean;
  canViewOutreach: boolean;
  teacherId?: string;
};
export type NavigationFeatures = {
  students: boolean; invoicing: boolean; tuitionBilling: boolean;
  teachers: boolean; reports: boolean; expenses: boolean; outreach: boolean;
};
export type WorkspaceMemory = {
  workspace: Workspace;
  destinations: Partial<Record<Workspace, string>>;
};

const within = (path: string, root: string) => path === root || path.startsWith(`${root}/`);
const validMonth = (month: string | null | undefined): month is string => Boolean(month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month));

export function workspaceForLocation(pathname: string, search = ""): Workspace | null {
  if (within(pathname, "/teachers")) return "teachers";
  if (["/students", "/invoices", "/payments"].some(root => within(pathname, root))) return "students";
  if (within(pathname, "/reports")) {
    const kind = new URLSearchParams(search).get("kind");
    return kind === "teachers" || kind === "teacher" ? "teachers" : "students";
  }
  return null;
}

export function workspaceNavigation(access: NavigationAccess, features: NavigationFeatures) {
  const students: NavigationItem[] = [], teachers: NavigationItem[] = [];
  const teacher = access.userRole === "TEACHER";
  if (features.tuitionBilling && access.canIssueMonthlyInvoices) students.push({ href: "/invoices/monthly", label: "Monthly billing", icon: "invoice" });
  if (features.students) students.push({ href: "/students", label: "Students", icon: "users" });
  if (features.invoicing) students.push({ href: "/invoices", label: "Invoices & receipts", icon: "invoice" });
  if (features.reports && access.canViewReports && !teacher) students.push({ href: "/reports?kind=enrolment", label: "Student reports", icon: "reports" });
  if (features.teachers && access.canViewTeachers) {
    teachers.push({ href: teacher && access.teacherId ? `/teachers/${encodeURIComponent(access.teacherId)}` : "/teachers", label: teacher ? "My teaching & pay" : "Teachers", icon: "teaching" });
    if (access.canManageTeachers && !teacher) teachers.push({ href: "/teachers/assignments", label: "Teaching assignments", icon: "assignments" });
  }
  // Report access is independent of permission to open teacher profiles.
  if (features.teachers && features.reports && access.canViewReports && !teacher) teachers.push({ href: "/reports?kind=teachers", label: "Teacher reports", icon: "reports" });
  const shared: NavigationItem[] = [{ href: "/", label: "Today", icon: "home" }];
  if (features.expenses && !teacher) shared.push({ href: "/expenses", label: "Expenses", icon: "expense" });
  if (features.outreach && access.canViewOutreach && !teacher) shared.push({ href: "/outreach", label: "Outreach", icon: "outreach" });
  return { students, teachers, shared };
}

/** Remember views/filters, never creation forms, exports, or arbitrary URLs. */
export function rememberWorkspaceLocation(href: string, workspace: Workspace, access: NavigationAccess, features: NavigationFeatures): string | null {
  if (!href.startsWith("/") || href.startsWith("//") || href.includes("\\") || href.length > 2048) return null;
  const url = new URL(href, "https://workspace.invalid");
  const path = url.pathname;
  if (workspaceForLocation(path, url.search) !== workspace) return null;
  if (/\/(new|edit|print)(\/|$)/.test(path)) return null;
  const menu = workspaceNavigation(access, features)[workspace];
  const kind = url.searchParams.get("kind") ?? "overview";
  const reports = path === "/reports" && menu.some(item => item.href.startsWith("/reports?"))
    && (workspace === "teachers" ? kind === "teachers" : ["overview", "enrolment", "billing", "finance"].includes(kind));
  let allowed = reports;
  if (workspace === "students") {
    allowed ||= within(path, "/invoices/monthly")
      ? path === "/invoices/monthly" && features.tuitionBilling && access.canIssueMonthlyInvoices
      : (features.invoicing && /^\/invoices(?:\/[^/]+)?$/.test(path)) || (features.students && /^\/students(?:\/[^/]+)?$/.test(path));
  } else if (features.teachers && access.canViewTeachers) {
    allowed ||= path === "/teachers/assignments" ? access.canManageTeachers && access.userRole !== "TEACHER"
      : access.userRole === "TEACHER" ? Boolean(access.teacherId && path === `/teachers/${encodeURIComponent(access.teacherId)}`)
      : /^\/teachers(?:\/[^/]+)?$/.test(path);
  }
  if (!allowed) return null;
  const clean = new URLSearchParams();
  for (const key of ["month", "window", "kind", "subjectId", "level", "teacherId", "tab", "plan", "q", "page", "status"]) {
    const value = url.searchParams.get(key);
    if (value && value.length <= 160 && (key !== "month" || validMonth(value))) clean.set(key, value);
  }
  return path + (clean.size ? `?${clean}` : "");
}

export function readWorkspaceMemory(raw: string | null, access: NavigationAccess, features: NavigationFeatures): WorkspaceMemory {
  const menu = workspaceNavigation(access, features);
  const result: WorkspaceMemory = { workspace: menu.students.length ? "students" : "teachers", destinations: {} };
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
  } catch { /* Missing/blocked/stale browser storage must not block navigation. */ }
  return result;
}

export function workspaceDestination(mode: Workspace, memory: WorkspaceMemory, access: NavigationAccess, features: NavigationFeatures, month?: string | null): string | null {
  const remembered = memory.destinations[mode];
  if (remembered) {
    const safe = rememberWorkspaceLocation(remembered, mode, access, features);
    if (safe) return safe;
  }
  const first = workspaceNavigation(access, features)[mode][0]?.href;
  if (!first) return null;
  if (!validMonth(month)) return first;
  const [path, query] = first.split("?");
  const params = new URLSearchParams(query);
  params.set("month", month);
  return `${path}?${params}`;
}
