/** View state only. Every destination still enforces its own server permissions. */
const record = "[A-Za-z0-9_-]{1,128}";
const reserved = /\/(?:new|edit|print|export|delete|create|update)(?:\/|$)/;
const month = /^\d{4}-(0[1-9]|1[0-2])$/;
const date = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function queryKeys(path: string, params: URLSearchParams): string[] | null {
  if (path === "/students") return ["q", "page"];
  if (new RegExp(`^/students/${record}$`).test(path)) return ["tab", "activity", "month"];
  if (path === "/invoices/monthly") return ["month", "view", "q", "page", "status", "subjectId", "level", "teacherId", "from", "to"];
  if (path === "/invoices") return ["q", "page", "status", "from", "to"];
  if (new RegExp(`^/(?:invoices|payments)/${record}$`).test(path)) return [];
  if (path === "/teachers" || path === "/teachers/assignments") return ["month", "q", "page", "subjectId", "teacherId", "level"];
  if (path === "/teachers/pay") return ["month", "year", "view", "q", "teacherId", "focusMonth"];
  if (new RegExp(`^/teachers/${record}$`).test(path)) return ["month", "tab", "section", "plan", "year", "view"];
  if (path === "/reports") return params.get("section") === "earnings" ? ["section", "view", "month", "year", "q", "teacherId", "focusMonth"] : ["kind", "month", "window", "subjectId", "level", "teacherId"];
  if (path === "/expenses") return ["q", "page", "from", "to"];
  if (new RegExp(`^/expenses/${record}$`).test(path)) return [];
  return null;
}

function validValue(key: string, value: string): boolean {
  if (!value || value.length > 160 || /[\u0000-\u001f\u007f]/.test(value)) return false;
  if (key === "month" || key === "focusMonth") return month.test(value);
  if (key === "year") return /^(?:19|[2-9]\d)\d{2}$/.test(value);
  if (key === "page") return /^[1-9]\d{0,5}$/.test(value);
  if (key === "window") return value === "6" || value === "12";
  if (key === "view") return value === "month" || value === "year" || value === "payments";
  if (key === "activity") return value === "invoices" || value === "payments";
  if (key === "kind") return ["overview", "enrolment", "teachers", "billing", "finance"].includes(value);
  if (key === "section") return ["earnings", "collections", "basis", "students", "trend", "profile", "rules", "assignments"].includes(value);
  if (key === "tab") return ["subjects", "account", "trend", "rules", "statement", "collections", "details", "access", "teaching", "pay", "setup"].includes(value);
  if (key === "from" || key === "to") {
    if (!date.test(value)) return false;
    return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  }
  return true;
}

/** Reject credentials/transient commands rather than retaining arbitrary URL data. */
export function safeReturnLocation(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048 || !value.startsWith("/")
      || value.startsWith("//") || /[\\#\u0000-\u0020\u007f]/.test(value)) return null;
  const url = new URL(value, "https://return.invalid");
  // Reject encoded path separators/dot segments and URL normalization aliases.
  if (url.origin !== "https://return.invalid" || url.pathname !== value.split("?")[0]
      || url.pathname.includes("%") || reserved.test(url.pathname)) return null;
  const allowed = queryKeys(url.pathname, url.searchParams);
  if (!allowed) return null;
  for (const [key, item] of url.searchParams) {
    if (!allowed.includes(key) || url.searchParams.getAll(key).length !== 1) return null;
    if (key === "view" && (url.pathname === "/invoices/monthly" ? item !== "payments" : !["month", "year"].includes(item))) return null;
    if (!validValue(key, item)) return null;
  }
  return url.pathname + (url.searchParams.size ? `?${url.searchParams}` : "");
}

/** A statement can return only to an earnings view, never an arbitrary view. */
export function safeEarningsReturnLocation(value: unknown): string | null {
  const safe = safeReturnLocation(value);
  if (!safe) return null;
  const url = new URL(safe, "https://return.invalid");
  if (url.pathname !== "/teachers/pay" && !(url.pathname === "/reports" && url.searchParams.get("section") === "earnings")) return null;
  const view = url.searchParams.get("view") ?? "month";
  if (view === "year" ? url.searchParams.has("month") : url.searchParams.has("year")) return null;
  const focus = url.searchParams.get("focusMonth");
  if (focus && (view === "year" ? focus.slice(0, 4) !== url.searchParams.get("year") : focus !== url.searchParams.get("month"))) return null;
  return safe;
}
