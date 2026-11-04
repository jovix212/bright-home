import type { EarningsOverviewDTO } from "./teacher-earnings-query";

/** Presentation rows only: preserve numeric RM values and the exact DTO basis. */
export function earningsExportTables(overview: EarningsOverviewDTO) {
  const period = overview.input.view === "year" ? String(overview.input.year) : overview.input.month;
  const context: (string | number | null)[][] = [
    ["View", overview.input.view], ["Selected period", period], ["Current Malaysia month", overview.todayMonth],
    ["Measure", "Earned remuneration including explicit adjustments; collection offsets are not deducted."],
    ["Total inclusion", "Applicable elapsed/current periods only. Future and outside-teaching-period cells are excluded."],
    ["Complete total (RM)", overview.totals.amount], ["Known subtotal (RM)", overview.totals.knownSubtotal],
    ["Approved subtotal (RM)", overview.totals.approvedSubtotal], ["Preview subtotal (RM)", overview.totals.previewSubtotal],
    ["Complete", overview.totals.complete ? "Yes" : "No"],
    ["Included from", overview.totals.includedPeriodRange?.from ?? null], ["Included through", overview.totals.includedPeriodRange?.to ?? null],
  ];
  const cells: (string | number | null)[][] = [["Teacher", "Teacher ID", "Month", "Earnings (RM)", "Basis", "Period state", "Settled", "Issues"],
    ...overview.rows.flatMap(row => row.cells.map(cell => [row.teacherName, row.teacherId, cell.month, cell.earnings, cell.basis, cell.periodState, cell.settled ? "Yes" : "No", cell.issues.join("; ")]))];
  const totals: (string | number | null)[][] = [["Scope", "Complete total (RM)", "Known subtotal (RM)", "Approved (RM)", "Preview (RM)", "Complete", "Included from", "Included through"],
    ...[...overview.rows.map(row => ({ label: row.teacherName, ...row.totals })), ...overview.monthTotals.map(month => ({ label: month.month, ...month })), { label: "All filtered teachers", ...overview.totals }]
      .map(total => [total.label, total.amount, total.knownSubtotal, total.approvedSubtotal, total.previewSubtotal, total.complete ? "Yes" : "No", total.includedPeriodRange?.from ?? null, total.includedPeriodRange?.to ?? null])];
  return { context, cells, totals };
}
