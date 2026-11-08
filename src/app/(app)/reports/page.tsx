import Link from "next/link";
import { AutoSubmitForm } from "@/components/operations/AutoSubmitForm";
import { notFound } from "next/navigation";
import { requirePermission, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { prisma } from "@/lib/db";
import { parseReport, buildTuitionReport, FINANCE_PERIODS } from "@/lib/tuition-reports";
import { formatRM, formatMonthShort } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";
import { MonthYearPicker } from "@/components/form/DatePicker";
import { ReportTable } from "@/components/operations/ReportTable";
import { EnrolmentChart } from "@/components/operations/EnrolmentChart";
import { TeacherEarningsScreen } from "@/components/operations/TeacherEarningsOverview";
import { earningsSearchParams } from "@/lib/teacher-earnings-query";
import { FEATURES } from "@/config/features";
import { reportSectionLinks } from "@/lib/report-navigation";
import { ReportNavigation } from "@/components/operations/ReportNavigation";
import { ReportExportMenu } from "@/components/operations/ReportExportMenu";
export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  requireFeature("reports"); const user = await requirePermission("report.view"); if (user.role === "TEACHER") notFound();
  const sp = await searchParams, params = new URLSearchParams(Object.entries(sp).filter((v): v is [string, string] => v[1] !== undefined));
  if (sp.section === "earnings") return <TeacherEarningsScreen params={earningsSearchParams(sp)} entry="reports" />;
  let input; try { input = parseReport(params); } catch (error) { return <><PageHeader title="Reports" /><div className="ops-page"><p className="ops-error">{error instanceof Error ? error.message : "Invalid report"}</p><Link className="ops-link" href="/reports">Reset filters</Link></div></>; }
  if (input.kind === "teacher") notFound();
  const [report, subjects, teachers, levels, canExport] = await Promise.all([buildTuitionReport(input), prisma.subject.findMany({ orderBy: { name: "asc" } }), prisma.teacher.findMany({ orderBy: { name: "asc" } }), prisma.feePlan.findMany({ distinct: ["level"], select: { level: true }, orderBy: { level: "asc" } }), hasPermission(user, "data.export")]);
  const canAccounts = FEATURES.accounting && await hasPermission(user, "accounts.view");
  const scoped = ["enrolment", "teachers"].includes(input.kind);
  const query = new URLSearchParams(Object.entries(input).filter((v): v is [string, string] => Boolean(v[1]))).toString();
  return <><PageHeader wide title="Reports" subtitle="Explore enrolment, teaching workload, unpaid fees and recorded costs" actions={canExport ? <ReportExportMenu query={query} /> : undefined} />
    <div className="ops-page space-y-5"><ReportNavigation items={reportSectionLinks({ ...input, section: input.kind }, FEATURES.teachers, canAccounts)} active={input.kind} currentHref={`/reports?${query}`} />
      {scoped && <p className="ops-note">Subject and form filters carry between Enrolment and Teachers. Whole-centre sections clear subject, form and teacher filters; Teacher earnings keeps only the teacher.</p>}
      <AutoSubmitForm className="flex flex-wrap gap-3 items-end"><input type="hidden" name="kind" value={input.kind} /><input type="hidden" name="window" value={input.window ?? "6"} />{input.period && <input type="hidden" name="period" value={input.period} />}<label className="ops-label">{input.period === "year" ? "Year (pick any month)" : "Month"}<MonthYearPicker label="Report month" name="month" defaultValue={input.month} required /></label>{scoped && <><label className="ops-label min-w-40">Subject<select className="ops-field" name="subjectId" defaultValue={input.subjectId}><option value="">All subjects</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className="ops-label min-w-32">Form / level<select className="ops-field" name="level" defaultValue={input.level}><option value="">All forms</option>{levels.map(s => <option key={s.level}>{s.level}</option>)}</select></label><label className="ops-label min-w-40">Teacher<select className="ops-field" name="teacherId" defaultValue={input.teacherId}><option value="">All teachers</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label></>}</AutoSubmitForm>
      <div><h2 className="font-semibold">{report.title}</h2><p className="ops-note">{formatMonthShort(report.month)} · {report.scope}</p></div>
      <div className="ops-metrics">{report.metrics.map(m => <div className="ops-metric" key={m.label}><p className="ops-metric-label">{m.label}</p><p className="ops-metric-value">{m.value === null ? <span className="text-base text-warning">Needs teacher pay setup</span> : m.money ? formatRM(m.value) : m.value.toLocaleString("en-MY")}</p>{m.note && <p className="ops-note mt-1 text-warning">{m.note}</p>}{"change" in m && <p className="ops-note mt-1">{m.change === null ? "Previous period unavailable" : `${m.change! > 0 ? "↑ +" : m.change! < 0 ? "↓ " : "→ "}${m.change}${m.percent === null ? "" : ` (${m.percent! > 0 ? "+" : ""}${m.percent}%)`} vs previous month`}</p>}</div>)}</div>
      {report.chart.length > 0 && !["finance", "billing"].includes(input.kind) && <EnrolmentChart key={input.kind} points={report.chart} kind={input.kind === "teachers" ? "teachers" : "enrolment"} window={input.window ?? "6"} query={query} />}

      {input.kind === "finance" && <div className="flex flex-wrap items-center justify-between gap-3"><p className="ops-note">{input.period === "day" ? "Money in and out on each day of the month." : input.period === "year" ? "Fees, teacher pay and expenses for each month of the year." : "Fees issued for the month, less teacher pay and expenses."}</p><nav className="report-segments" aria-label="Profit and loss period">{FINANCE_PERIODS.map(p => { const params = new URLSearchParams(query); if (p.id === "month") params.delete("period"); else params.set("period", p.id); return <Link key={p.id} href={`/reports?${params}`} aria-current={(input.period ?? "month") === p.id ? "true" : undefined}>{p.label}</Link>; })}</nav></div>}
      {(input.kind === "teachers" || (input.kind === "finance" && !input.period)) && <div className="flex flex-wrap items-center justify-between gap-3"><p className="ops-note">{input.kind === "teachers" ? "Monthly student counts for each teacher’s subject and form. Earnings stay in the teacher’s pay statement." : "Compare monthly fees and recorded costs over the selected period."}</p><div className="report-segments" aria-label="Report trend period">{["6", "12"].map(value => { const params = new URLSearchParams(query); params.set("window", value); return <Link key={value} href={`/reports?${params}`} aria-current={(input.window ?? "6") === value ? "true" : undefined}>{value} months</Link>; })}</div></div>}
      <p className="bh-phone-only ops-banner" data-tone="info">The detailed tables for this report are easier to read on a computer. The totals above are the same; export or open on a computer for every row.</p>
      {report.sections.map(section => <div key={`${query}:${section.title}`} className="bh-desk-only" id={section.title === "Monthly student roster" ? "monthly-roster" : undefined}><ReportTable section={section} /></div>)}
      <details className="ops-card p-5"><summary className="text-sm cursor-pointer font-medium">Report basis & limitations</summary><div className="space-y-2 pt-4"><p className="ops-note">{report.comparison}</p>{report.basis.map(b => <p className="ops-note" key={b}>{b}</p>)}<p className="ops-note">Generated {new Date(report.generatedAt).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur" })} (Malaysia time). Exports include every matching row across all pages.</p></div></details>
    </div></>;
}
