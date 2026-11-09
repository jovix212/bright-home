import { reportTrend, printableReportSections } from "@/lib/report-trend";
import { renderPdfReport, formatPdfCell } from "@/lib/pdf-report";
import { formatRM, formatMonthShort } from "@/lib/format";
import * as XLSX from "xlsx";
import { NextResponse } from "next/server";
import { parseReport, buildTuitionReport } from "@/lib/tuition-reports";
import { reportAccess } from "@/lib/report-access";
import { spreadsheetText } from "@/lib/spreadsheet";
import { getOrgSettingsWithoutLogo, appIdentity } from "@/lib/org";
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  let input; try { input = parseReport(params); } catch (error) { return new NextResponse(error instanceof Error ? error.message : "Invalid report", { status: 400 }); }
  const denied = await reportAccess(input, true); if (denied) return new NextResponse(denied === 401 ? "Unauthorized" : "Forbidden", { status: denied });
  const format = params.get("format") || "xlsx";
  if (!["xlsx", "csv", "pdf"].includes(format)) return new NextResponse("Choose Excel, CSV or PDF.", { status: 400 });
  const [report, org] = await Promise.all([buildTuitionReport(input), getOrgSettingsWithoutLogo()]);
  const trend = reportTrend(report, input);
  const metadata = [["Organisation", org.name], ["Report", report.title], ["Service month", report.month], ["Scope", report.scope], ["Comparison", report.comparison], ["Generated at (UTC)", report.generatedAt], ...report.basis.map((b, i) => [`Basis ${i + 1}`, b])];
  const metrics = [["Measure", "Value", "Unit", "Change", "Change (%)"], ...report.metrics.map(m => [m.label, m.value, m.money ? "RM" : "Count", m.change ?? null, m.percent ?? null])];
  const safe = (rows: (string | number | null)[][]) => rows.map(row => row.map(v => typeof v === "string" ? spreadsheetText(v) : v));
  const filename = `${(appIdentity(org).appName.replace(/[^\w.-]+/g, "_") || "Tuition").slice(0, 40)}_${input.kind}${input.period ? `_${input.period}` : ""}_${input.period === "year" ? input.month.slice(0, 4) : input.month}.${format}`;
  const headers = { "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" };
  if (format === "pdf") {
    const generated = `Generated ${new Date(report.generatedAt).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur" })} (Malaysia time)`;
    const pdf = renderPdfReport({ organisation: org.name, title: report.title, subtitle: `${formatMonthShort(report.month)} · ${report.scope}`, generated,
      metrics: report.metrics.map(m => ({ label: m.label, value: m.value === null ? "N/A" : m.money ? formatRM(m.value) : formatPdfCell(m.value, "") })),
      tables: [...(report.chart.length && !["finance", "billing"].includes(input.kind) ? [reportTrend(report, input)] : []), ...printableReportSections(report.sections)],
      notes: [report.comparison, ...report.basis] });
    return new NextResponse(pdf as BodyInit, { headers: { ...headers, "Content-Type": "application/pdf" } });
  }
  if (format === "csv") {
    const rows = [...metadata, [], ...metrics, [], ...(report.chart.length ? [[trend.title], trend.columns, ...trend.rows] : []), ...report.sections.flatMap(s => [[], [s.title], s.columns, ...s.rows])];
    const ws = XLSX.utils.aoa_to_sheet(safe(rows));
    return new NextResponse(`\uFEFF${XLSX.utils.sheet_to_csv(ws)}`, { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
  }
  const wb = XLSX.utils.book_new();
  function sheet(name: string, rows: (string | number | null)[][]) {
    const ws = XLSX.utils.aoa_to_sheet(safe(rows));
    const count = Math.max(...rows.map(r => r.length), 1);
    ws["!cols"] = Array.from({ length: count }, (_, i) => ({ wch: Math.min(52, Math.max(14, ...rows.map(r => String(r[i] ?? "").length + 2))) }));
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  }
  sheet("Report context", metadata); sheet("Summary", metrics);
  if (report.chart.length) sheet("Trend", [trend.columns, ...trend.rows]);
  report.sections.forEach((s, i) => sheet(`${i + 1} ${s.title.replace(/[\\/?*\[\]:]/g, " ")}`, [s.columns, ...s.rows]));
  return new NextResponse(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), { headers: { ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
}
