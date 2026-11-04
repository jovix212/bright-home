import { validMonth } from "./tuition-calculation";
import type { NavigationFeatures } from "./workspace-navigation";

export type TodayTask = { id: string; title: string; description: string; href: string };

/** Presentation only: each destination still authorizes its own server read/write. */
export function todayWorkspaceLinks(input: {
  role: string; keys: readonly string[]; features: NavigationFeatures;
  ownTeacherId?: string | null; month: string;
}): TodayTask[] {
  const { role, keys, features: f, ownTeacherId, month } = input;
  if (!validMonth(month)) throw new Error("Choose a valid month.");
  const tasks: TodayTask[] = [];
  const allowed = (key: string) => role === "OWNER" || keys.includes(key);
  const monthly = f.tuitionBilling && f.invoicing && f.students && allowed("invoice.monthly.create");
  if (role === "TEACHER") {
    if (f.teachers && ownTeacherId) {
      tasks.push({ id: "attendance", title: "Mark attendance for a class", description: "Record a class you taught and tick who came.", href: "/attendance" });
      tasks.push({ id: "teaching", title: "My teaching this month", description: "Assigned students, subjects and workload.",
        href: `/teachers/${encodeURIComponent(ownTeacherId)}?${new URLSearchParams({ month, tab: "teaching", section: "students" })}` });
      tasks.push({ id: "own-earnings", title: "My earnings at a glance", description: `${month.slice(0, 4)} monthly earnings and statement details.`,
        href: `/teachers/pay?${new URLSearchParams({ view: "year", year: month.slice(0, 4) })}` });
    }
    if (monthly) {
      tasks.push({ id: "assigned-billing", title: "Assigned billing students", description: "Open the students assigned to your billing access.", href: "/students" });
      tasks.push({ id: "monthly-billing", title: "Prepare monthly billing", description: "Review eligible enrolments before issuing invoices.", href: `/invoices/monthly?${new URLSearchParams({ month })}` });
    }
    return tasks;
  }
  if (monthly) tasks.push({ id: "monthly-billing", title: "Prepare monthly billing", description: "Review eligible enrolments before issuing invoices.", href: `/invoices/monthly?${new URLSearchParams({ month })}` });
  else if (!f.tuitionBilling && f.invoicing && f.students && allowed("invoice.create")) tasks.push({ id: "manual-invoice", title: "Create an invoice", description: "Prepare a draft for the selected students.", href: "/invoices/new" });
  if (f.reports && allowed("report.view")) tasks.push({ id: "setup-review", title: "Review tuition setup", description: "Check the existing enrolment and teaching setup report.", href: `/reports?${new URLSearchParams({ kind: "overview", month })}` });
  if (f.teachers && (allowed("teacher.view") || f.reports && allowed("report.view"))) tasks.push({ id: "earnings", title: "Review monthly earnings", description: "Check calculated earnings and open statement details.",
    href: `${allowed("teacher.view") ? "/teachers/pay?" : "/reports?section=earnings&"}${new URLSearchParams({ view: "month", month })}` });
  if (f.expenses) {
    const range = todayMonthRange(month);
    tasks.push({ id: "expenses", title: "Review recorded expenses", description: "Record or edit costs from the month's expense list.", href: `/expenses?${new URLSearchParams(range)}` });
  }
  return tasks;
}

/** Calendar strings passed to the same inclusive date parser as the linked lists. */
export function todayMonthRange(month: string) {
  if (!validMonth(month)) throw new Error("Choose a valid month.");
  const [year, number] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${lastDay}` };
}

/** Due labels compare Malaysia calendar days, not elapsed hours or server timezone. */
export function todayDueLabel(due: Date, today: string) {
  const dueDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(due);
  const days = Math.round((Date.parse(`${dueDay}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return { overdue: days < 0, text: days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? "Due today" : `Due in ${days}d` };
}
