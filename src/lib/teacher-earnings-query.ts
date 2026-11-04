import { prisma } from "./db";
import { earningsAccess, EarningsReadError, type EarningsEntry } from "./teacher-earnings-access";
import { buildTeacherEarningsOverview, resolveEarningsPeriods, type EarningsPeriodInput } from "./teacher-earnings-overview";
import { teacherInclude, teacherMonth } from "./teacher-service";
import { currentMonth } from "./teacher-calculation";
import { validMonth } from "./tuition-calculation";

export type EarningsOverviewDTO = ReturnType<typeof buildTeacherEarningsOverview>;
export type EarningsQuery = { period: EarningsPeriodInput; q: string; teacherId: string; detailTeacherId: string; detailMonth: string; focusMonth: string };

export function earningsSearchParams(values: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, item);
  return params;
}

export function parseEarningsQuery(params: URLSearchParams, todayMonth: string): EarningsQuery {
  for (const key of ["view", "month", "year", "q", "teacherId", "detailTeacherId", "detailMonth", "focusMonth"]) {
    if (params.getAll(key).length > 1) throw new EarningsReadError(`Choose one ${key} value.`, 400);
  }
  const view = params.get("view") ?? "month";
  let period: EarningsPeriodInput;
  if (view === "month") period = { view, month: params.get("month") ?? todayMonth };
  else if (view === "year" && /^(?:19|[2-9]\d)\d{2}$/.test(params.get("year") ?? todayMonth.slice(0, 4))) {
    period = { view, year: Number(params.get("year") ?? todayMonth.slice(0, 4)) };
  } else throw new EarningsReadError("Choose a month or a year from 1900 to 9999.", 400);
  let selection;
  try { selection = resolveEarningsPeriods(period, todayMonth); }
  catch (error) { throw new EarningsReadError(error instanceof Error ? error.message : "Invalid period.", 400); }
  const q = (params.get("q") ?? "").trim(), teacherId = params.get("teacherId") ?? "", detailTeacherId = params.get("detailTeacherId") ?? "", detailMonth = params.get("detailMonth") ?? "";
  if (q.length > 100 || /[\u0000-\u001f\u007f]/.test(q)) throw new EarningsReadError("Use a teacher search of up to 100 characters.", 400);
  if ([teacherId, detailTeacherId].some(id => id && !/^[A-Za-z0-9_-]{1,128}$/.test(id))) throw new EarningsReadError("Choose a valid teacher.", 400);
  if (Boolean(detailTeacherId) !== Boolean(detailMonth) || detailMonth && (!validMonth(detailMonth) || !selection.months.includes(detailMonth))) {
    throw new EarningsReadError("Choose a statement month within this view.", 400);
  }
  const focusMonth = params.get("focusMonth") ?? "";
  if (focusMonth && (!validMonth(focusMonth) || !selection.months.includes(focusMonth))) throw new EarningsReadError("Choose a focus month within this view.", 400);
  return { period, q, teacherId, detailTeacherId, detailMonth, focusMonth };
}

export function earningsQueryString(query: EarningsQuery, entry: "teachers" | "reports") {
  const params = new URLSearchParams();
  if (entry === "reports") params.set("section", "earnings");
  params.set("view", query.period.view);
  if (query.period.view === "year") params.set("year", String(query.period.year));
  else params.set("month", query.period.month);
  if (query.q) params.set("q", query.q);
  if (query.teacherId) params.set("teacherId", query.teacherId);
  return params.toString();
}

/** One coherent source read, then the independently reviewed in-memory builder.
 * Raw enrolments, student contacts and pay rules never leave this adapter. */
export async function loadTeacherEarnings(params: URLSearchParams, entry: EarningsEntry) {
  const access = await earningsAccess(entry);
  const todayMonth = currentMonth(), query = parseEarningsQuery(params, todayMonth);
  if (access.ownId && [query.teacherId, query.detailTeacherId].some(id => id && id !== access.ownId)) throw new EarningsReadError("Forbidden", 403);
  const selection = resolveEarningsPeriods(query.period, todayMonth);
  const first = selection.months[0], last = selection.months[selection.months.length - 1];
  const teachers = await prisma.$transaction(tx => tx.teacher.findMany({
    where: {
      ...(access.ownId ? { id: access.ownId } : {}),
      OR: [
        { startMonth: { lte: last }, OR: [{ endMonth: null }, { endMonth: { gt: first } }] },
        { statements: { some: { month: { gte: first, lte: last } } } },
      ],
    },
    include: { ...teacherInclude, statements: { where: { month: { gte: first, lte: last } }, include: { adjustments: true, settlement: true } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  }), { isolationLevel: "RepeatableRead", maxWait: 10000, timeout: 30000 });
  const selected = teachers.filter(teacher => (!query.teacherId || teacher.id === query.teacherId)
    && (!query.q || teacher.name.toLocaleLowerCase("en-MY").includes(query.q.toLocaleLowerCase("en-MY"))));
  const overview = buildTeacherEarningsOverview(selected, query.period, todayMonth, teacherMonth);
  const detailRow = query.detailMonth ? overview.rows.find(row => row.teacherId === query.detailTeacherId) : undefined;
  const detailCell = detailRow?.cells.find(cell => cell.month === query.detailMonth);
  const detailSource = detailRow && selected.find(teacher => teacher.id === detailRow.teacherId);
  // A read-only statement summary for report-only staff. The builder guards
  // malformed saved totals before teacherMonth is allowed to consume them.
  const calculation = detailCell && detailCell.basis !== "INCOMPLETE" && detailCell.earnings !== null && detailSource
    ? teacherMonth(detailSource, detailCell.month) : null;
  const detail = detailRow && detailCell ? {
    teacherId: detailRow.teacherId, teacherName: detailRow.teacherName, ...detailCell,
    gross: calculation?.gross ?? null, adjustment: calculation?.adjustment ?? null,
    mode: calculation?.mode ?? null, approvedAt: calculation?.approved?.approvedAt.toISOString() ?? null,
    adjustments: calculation?.approved?.adjustments.map(item => ({ amount: item.amount, reason: item.reason, date: item.createdAt.toISOString() })) ?? [],
  } : null;
  return {
    access, query, overview, detail, generatedAt: new Date().toISOString(),
    teacherOptions: access.ownId ? [] : teachers.map(teacher => ({ id: teacher.id, name: teacher.name })),
  };
}

export type TeacherEarningsRead = Awaited<ReturnType<typeof loadTeacherEarnings>>;
