import type { TuitionReport, ReportInput } from "./tuition-reports";
import type { ReportSection } from "@/components/operations/ReportTable";
export function reportTrend(report: TuitionReport, input: ReportInput): ReportSection {
  const teachers = input.kind === "teachers";
  return { title: `${input.window ?? "6"}-month ${teachers ? "teaching coverage" : "enrolment"} trend`,
    columns: ["Month", teachers ? "Teachers teaching" : "Unique students", teachers ? "Assigned enrolments" : "Subject enrolments", "Status"],
    rows: report.chart.map(p => [p.month, teachers ? p.teachers : p.students, p.enrolments, p.students === null ? "No observed history" : p.partial ? "Live current month" : "Completed month"]) };
}

/** Keep long month matrices legible on paper while retaining every selected month. */
export function printableReportSections(sections: ReportSection[]): ReportSection[] {
  return sections.flatMap(section => {
    const monthly = section.columns.map((name, index) => ({ name, index })).filter(c => /^\d{4}-(0[1-9]|1[0-2])$/.test(c.name));
    if (monthly.length <= 6) return [section];
    const identity = section.columns.map((_, index) => index).filter(index => !monthly.some(c => c.index === index));
    return Array.from({ length: Math.ceil(monthly.length / 6) }, (_, chunk) => {
      const months = monthly.slice(chunk * 6, chunk * 6 + 6), indexes = [...identity, ...months.map(c => c.index)];
      return { title: `${section.title} · ${months[0].name} to ${months.at(-1)!.name}`, columns: indexes.map(index => section.columns[index]), rows: section.rows.map(row => indexes.map(index => row[index])) };
    });
  });
}
