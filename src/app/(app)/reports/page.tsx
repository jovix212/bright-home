import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { prisma } from "@/lib/db";
import { parseReport, buildTuitionReport } from "@/lib/tuition-reports";
import { formatRM } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";
import { MonthYearPicker } from "@/components/form/DatePicker";
import { ReportTable } from "@/components/operations/ReportTable";
import { EnrolmentChart } from "@/components/operations/EnrolmentChart";
const tabs = [{ id: "overview", name: "Overview" }, { id: "enrolment", name: "Enrolment & subjects" }, { id: "teachers", name: "Teachers" }, { id: "billing", name: "Billing & collections" }, { id: "finance", name: "Fees & costs" }];
export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  requireFeature("reports"); const user = await requirePermission("report.view"); if (user.role === "TEACHER") notFound();
  const sp = await searchParams, params = new URLSearchParams(Object.entries(sp).filter((v): v is [string, string] => v[1] !== undefined));
  let input; try { input = parseReport(params); } catch (error) { return <><PageHeader title="Reports" /><div className="ops-page"><p className="ops-error">{error instanceof Error ? error.message : "Invalid report"}</p><Link className="ops-link" href="/reports">Reset filters</Link></div></>; }
  if (input.kind === "teacher") notFound();
  const [report, subjects, teachers, levels, canExport] = await Promise.all([buildTuitionReport(input), prisma.subject.findMany({ orderBy: { name: "asc" } }), prisma.teacher.findMany({ orderBy: { name: "asc" } }), prisma.feePlan.findMany({ distinct: ["level"], select: { level: true }, orderBy: { level: "asc" } }), hasPermission(user, "data.export")]);
  const scoped = ["enrolment", "teachers"].includes(input.kind);
  const query = new URLSearchParams(Object.entries(input).filter((v): v is [string, string] => Boolean(v[1]))).toString();
  return <><PageHeader wide title="Reports" subtitle="Explore enrolment, teaching workload, unpaid fees and recorded costs" actions={canExport ? <div className="flex flex-wrap gap-2"><Link className="ops-button-secondary" href={`/api/reports/export?${query}&format=xlsx`}>Excel</Link><Link className="ops-button-secondary" href={`/api/reports/export?${query}&format=csv`}>CSV</Link><Link className="ops-button-secondary" href={`/reports/print?${query}`} target="_blank">PDF / Print</Link></div> : undefined} />
    <div className="ops-page space-y-5"><nav className="ops-tabs" aria-label="Report sections">{tabs.map(t => <Link key={t.id} className="ops-tab" aria-current={input.kind === t.id ? "page" : undefined} href={`/reports?kind=${t.id}&month=${input.month}&window=${input.window ?? "6"}`}>{t.name}</Link>)}</nav>
      <form method="get" className="flex flex-wrap gap-3 items-end"><input type="hidden" name="kind" value={input.kind} /><input type="hidden" name="window" value={input.window ?? "6"} /><label className="ops-label">Month<MonthYearPicker label="Report month" name="month" defaultValue={input.month} required /></label>{scoped && <><label className="ops-label min-w-40">Subject<select className="ops-field" name="subjectId" defaultValue={input.subjectId}><option value="">All subjects</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className="ops-label min-w-32">Form / level<select className="ops-field" name="level" defaultValue={input.level}><option value="">All forms</option>{levels.map(s => <option key={s.level}>{s.level}</option>)}</select></label><label className="ops-label min-w-40">Teacher<select className="ops-field" name="teacherId" defaultValue={input.teacherId}><option value="">All teachers</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label></>}<button className="ops-button-secondary">Apply filters</button></form>
      <div><h2 className="font-semibold">{report.title}</h2><p className="ops-note">{report.month} · {report.scope}</p></div>
      <div className="ops-metrics">{report.metrics.map(m => <div className="ops-metric" key={m.label}><p className="ops-metric-label">{m.label}</p><p className="ops-metric-value">{m.value === null ? "N/A" : m.money ? formatRM(m.value) : m.value.toLocaleString("en-MY")}</p>{"change" in m && <p className="ops-note mt-1">{m.change === null ? "Previous period unavailable" : `${m.change! > 0 ? "↑ +" : m.change! < 0 ? "↓ " : "→ "}${m.change}${m.percent === null ? "" : ` (${m.percent! > 0 ? "+" : ""}${m.percent}%)`} vs previous month`}</p>}</div>)}</div>
      {report.chart.length > 0 && !["finance", "billing"].includes(input.kind) && <EnrolmentChart key={input.kind} points={report.chart} kind={input.kind === "teachers" ? "teachers" : "enrolment"} window={input.window ?? "6"} query={query} />}

      {["teachers", "finance"].includes(input.kind) && <div className="flex flex-wrap items-center justify-between gap-3"><p className="ops-note">{input.kind === "teachers" ? "Monthly student counts for each teacher’s subject and form. Earnings stay in the teacher’s pay statement." : "Compare monthly fees and recorded costs over the selected period."}</p><div className="report-segments" aria-label="Report trend period">{["6", "12"].map(value => { const params = new URLSearchParams(query); params.set("window", value); return <Link key={value} href={`/reports?${params}`} aria-current={(input.window ?? "6") === value ? "true" : undefined}>{value} months</Link>; })}</div></div>}
      {report.sections.map(section => <div key={`${query}:${section.title}`} id={section.title === "Monthly student roster" ? "monthly-roster" : undefined}><ReportTable section={section} /></div>)}
      <details className="ops-card p-5"><summary className="text-sm cursor-pointer font-medium">Report basis & limitations</summary><div className="space-y-2 pt-4"><p className="ops-note">{report.comparison}</p>{report.basis.map(b => <p className="ops-note" key={b}>{b}</p>)}<p className="ops-note">Generated {new Date(report.generatedAt).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur" })} (Malaysia time). Exports include every matching row across all pages.</p></div></details>
    </div></>;
}
