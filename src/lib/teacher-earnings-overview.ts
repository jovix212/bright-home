import { eligibleMonth, validMonth } from "./tuition-calculation";

export type EarningsPeriodInput =
  | { view: "month"; month: string }
  | { view: "year"; year: number };

export type EarningsPeriodSelection = {
  input: EarningsPeriodInput;
  todayMonth: string;
  months: string[];
  elapsedMonths: string[];
  futureMonths: string[];
};

/** Calendar selection only. The caller supplies the current Malaysia month;
 * this helper neither reads the clock nor calculates or approves earnings. */
export function resolveEarningsPeriods(input: unknown, todayMonth: string): EarningsPeriodSelection {
  if (typeof todayMonth !== "string" || !validMonth(todayMonth)) {
    throw new Error("Supply a valid current Malaysia month.");
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Choose a month or year view.");
  }
  const value = input as Record<string, unknown>;
  let selection: EarningsPeriodInput;
  let months: string[];
  if (value.view === "month") {
    if (typeof value.month !== "string" || !validMonth(value.month)) {
      throw new Error("Choose a valid earnings month.");
    }
    selection = { view: "month", month: value.month };
    months = [value.month];
  } else if (value.view === "year") {
    if (typeof value.year !== "number" || !Number.isInteger(value.year) || value.year < 1900 || value.year > 9999) {
      throw new Error("Choose an earnings year from 1900 to 9999.");
    }
    selection = { view: "year", year: value.year };
    months = Array.from({ length: 12 }, (_, index) => `${value.year}-${String(index + 1).padStart(2, "0")}`);
  } else {
    throw new Error("Choose a month or year view.");
  }
  return {
    input: selection,
    todayMonth,
    months,
    // Includes the current, still provisional month; the earnings DTO will
    // distinguish CURRENT from completed periods and mark preview amounts.
    elapsedMonths: months.filter(month => month <= todayMonth),
    futureMonths: months.filter(month => month > todayMonth),
  };
}

export type EarningsTeacherSource = {
  id: string; name: string; startMonth: string; endMonth: string | null;
  statements: { month: string; snapshot: unknown; settlement?: unknown }[];
};
export type EarningsCell = {
  month: string; earnings: number | null;
  basis: "APPROVED" | "PREVIEW" | "INCOMPLETE";
  periodState: "ELAPSED" | "CURRENT" | "FUTURE" | "OUTSIDE_TEACHING_PERIOD";
  settled: boolean; issues: string[];
};
export type EarningsTotals = {
  amount: number | null; knownSubtotal: number; approvedSubtotal: number;
  previewSubtotal: number; includedPeriodRange: { from: string; to: string } | null;
  complete: boolean; previewCellCount: number;
};
export type EarningsMonthResolver<T> = (teacher: T, month: string) => {
  payable: number; issues: string[];
  approved: { settlement: unknown } | null;
};

function validEarningsAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && Number.isSafeInteger(Math.round(value * 100)) &&
    Math.abs(value * 100 - Math.round(value * 100)) <= 0.00001;
}

function validSavedSnapshot(snapshot: unknown): boolean {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return false;
  const value = snapshot as Record<string, unknown>;
  return validEarningsAmount(value.gross) && Array.isArray(value.issues) && value.issues.every(issue => typeof issue === "string");
}

function totalEarnings(cells: EarningsCell[]): EarningsTotals {
  const included = cells.filter(c => c.periodState !== "FUTURE" && c.periodState !== "OUTSIDE_TEACHING_PERIOD");
  const includedMonths = [...new Set(included.map(cell => cell.month))].sort();
  let approved = 0, preview = 0, previewCellCount = 0;
  for (const cell of included) {
    if (cell.earnings === null) continue;
    const sen = Math.round(cell.earnings * 100);
    if (cell.basis === "APPROVED") approved += sen;
    else { preview += sen; previewCellCount++; }
    if (!Number.isSafeInteger(approved) || !Number.isSafeInteger(preview) || !Number.isSafeInteger(approved + preview)) {
      throw new Error("Earnings total exceeds safe monetary precision.");
    }
  }
  const complete = included.length > 0 && included.every(c => c.earnings !== null);
  return {
    amount: complete ? (approved + preview) / 100 : null,
    knownSubtotal: (approved + preview) / 100,
    approvedSubtotal: approved / 100, previewSubtotal: preview / 100,
    includedPeriodRange: includedMonths.length ? { from: includedMonths[0], to: includedMonths[includedMonths.length - 1] } : null,
    complete, previewCellCount,
  };
}

/** Supply the existing teacherMonth service as resolveMonth at the server
 * boundary. Injection keeps this projection free of database initialization;
 * it is never a caller-selected payroll formula or an authorization layer. */
export function buildTeacherEarningsOverview<T extends EarningsTeacherSource>(
  teachers: readonly T[], input: unknown, todayMonth: string, resolveMonth: EarningsMonthResolver<T>,
) {
  const selection = resolveEarningsPeriods(input, todayMonth);
  if (new Set(teachers.map(t => t.id)).size !== teachers.length) throw new Error("Duplicate teacher in earnings scope.");
  const rows = teachers.filter(t => selection.months.some(month =>
    eligibleMonth(t.startMonth, t.endMonth, month) || t.statements.some(s => s.month === month),
  )).map(teacher => {
    const cells: EarningsCell[] = selection.months.map(month => {
      const saved = teacher.statements.find(statement => statement.month === month);
      const future = month > todayMonth;
      const active = eligibleMonth(teacher.startMonth, teacher.endMonth, month);
      const periodState: EarningsCell["periodState"] = future ? "FUTURE"
        : !active && !saved ? "OUTSIDE_TEACHING_PERIOD" : month === todayMonth ? "CURRENT" : "ELAPSED";
      if ((!active || future) && !saved) {
        return { month, earnings: null, basis: "PREVIEW", periodState, settled: false, issues: [] };
      }
      // Prisma JSON is runtime data. Check the saved numeric source before
      // teacherMonth can coerce/round it; never replace an invalid approved
      // snapshot with today's pay rules or a fabricated zero.
      if (saved && !validSavedSnapshot(saved.snapshot)) {
        return { month, earnings: null, basis: "INCOMPLETE", periodState,
          settled: Boolean(saved.settlement), issues: ["Saved earnings snapshot is invalid. Review the approved statement."] };
      }
      const result = resolveMonth(teacher, month);
      const issues = [...result.issues];
      if (!validEarningsAmount(result.payable)) {
        issues.push("Earnings amount is invalid.");
      }
      return {
        month, earnings: issues.length ? null : result.payable,
        basis: issues.length ? "INCOMPLETE" : result.approved ? "APPROVED" : "PREVIEW",
        periodState, settled: Boolean(result.approved?.settlement), issues,
      };
    });
    return { teacherId: teacher.id, teacherName: teacher.name, cells, totals: totalEarnings(cells) };
  }).sort((a, b) => a.teacherName.localeCompare(b.teacherName) || a.teacherId.localeCompare(b.teacherId));
  return {
    ...selection, rows,
    monthTotals: selection.months.map((month, index) => ({
      month, ...totalEarnings(rows.map(row => row.cells[index])),
    })),
    totals: totalEarnings(rows.flatMap(row => row.cells)),
  };
}
