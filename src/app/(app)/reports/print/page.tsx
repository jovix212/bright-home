import { reportTrend, printableReportSections } from "@/lib/report-trend";
import { notFound } from "next/navigation";
import { parseReport, buildTuitionReport } from "@/lib/tuition-reports";
import { reportAccess } from "@/lib/report-access";
import { getOrgSettingsWithoutLogo } from "@/lib/org";
import { PrintButton } from "@/components/operations/PrintButton";
import { ReportTable } from "@/components/operations/ReportTable";
import { formatRM, formatMonthShort } from "@/lib/format";
export default async function PrintReportPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams; let input;
  try { input = parseReport(new URLSearchParams(Object.entries(sp).filter((v): v is [string, string] => v[1] !== undefined))); } catch { notFound(); }
  if (await reportAccess(input, true)) notFound();
  const [report, org] = await Promise.all([buildTuitionReport(input), getOrgSettingsWithoutLogo()]);
  return <div className="ops-page pt-8"><div className="bh-no-print mb-5"><PrintButton /><p className="ops-note mt-2">For a PDF file, use Export → PDF on the report instead. This page contains all matching rows.</p></div><article className="bh-print-area ops-report space-y-5"><header><p className="text-sm text-muted">{org.name}</p><h1 className="text-2xl font-semibold mt-1">{report.title}</h1><p className="text-sm mt-2">{formatMonthShort(report.month)} · {report.scope}</p><p className="ops-note">Generated {new Date(report.generatedAt).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur" })} MYT</p></header><div className="ops-metrics">{report.metrics.map(m => <div className="ops-metric" key={m.label}><p className="ops-metric-label">{m.label}</p><p className="ops-metric-value">{m.value === null ? "N/A" : m.money ? formatRM(m.value) : m.value}</p></div>)}</div>{report.chart.length > 0 && !["finance", "billing"].includes(input.kind) && <ReportTable printable section={reportTrend(report, input)} />}{printableReportSections(report.sections).map(section => <ReportTable key={section.title} section={section} printable />)}<footer className="space-y-1"><p className="ops-note">{report.comparison}</p>{report.basis.map(b => <p key={b} className="ops-note">{b}</p>)}</footer></article></div>;
}
