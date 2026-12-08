import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { MonthYearPicker } from "@/components/form/DatePicker";
import { formatBillingMonth, formatRM } from "@/lib/format";
import { EarningsReadError } from "@/lib/teacher-earnings-access";
import { earningsQueryString, loadTeacherEarnings, type TeacherEarningsRead } from "@/lib/teacher-earnings-query";
import type { EarningsCell, EarningsTotals } from "@/lib/teacher-earnings-overview";
import { TeacherEarningsFocus } from "./TeacherEarningsFocus";
import { ReportNavigation } from "./ReportNavigation";
import { reportSectionLinks } from "@/lib/report-navigation";
import { FEATURES } from "@/config/features";
import { hasPermission, requireUser } from "@/lib/auth";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (month: string) => formatBillingMonth(month, `${month}-01`);
const totalAmount = (total: EarningsTotals) => total.amount !== null ? formatRM(total.amount) : total.includedPeriodRange ? "Incomplete" : "—";
function rangeLabel(total: EarningsTotals) {
  const range = total.includedPeriodRange;
  return !range ? "No applicable elapsed periods" : range.from === range.to ? monthName(range.from)
    : `${MONTHS[Number(range.from.slice(5)) - 1]}–${MONTHS[Number(range.to.slice(5)) - 1]} ${range.to.slice(0, 4)}`;
}
function cellStatus(cell: EarningsCell) {
  if (cell.periodState === "OUTSIDE_TEACHING_PERIOD") return "Not teaching";
  if (cell.periodState === "FUTURE" && cell.earnings === null) return "Future";
  return [cell.basis === "INCOMPLETE" ? "Needs review" : cell.basis === "APPROVED" ? "Approved" : "Not yet approved",
    cell.settled ? "Settled" : "", cell.periodState === "CURRENT" ? "In progress" : cell.periodState === "FUTURE" ? "Future" : ""].filter(Boolean).join(" · ");
}
function cellAmount(cell: EarningsCell) { return cell.earnings !== null ? formatRM(cell.earnings) : cell.basis === "INCOMPLETE" ? "Needs review" : "—"; }

export async function TeacherEarningsScreen({ params, entry = "teachers" }: { params: URLSearchParams; entry?: "teachers" | "reports" }) {
  let read: TeacherEarningsRead;
  try { read = await loadTeacherEarnings(params, entry); }
  catch (error) {
    if (!(error instanceof EarningsReadError)) throw error;
    if (error.status === 401) redirect("/login");
    if (error.status !== 400) notFound();
    return <><PageHeader wide title="Teacher earnings" /><div className="ops-page space-y-4"><p className="ops-error">{error.message}</p><Link className="ops-link" href={entry === "reports" ? "/reports?section=earnings" : "/teachers/pay"}>Reset earnings filters</Link></div></>;
  }
  const { overview, query, access } = read;
  const canAccounts = entry === "reports" && FEATURES.accounting && await hasPermission(await requireUser(), "accounts.view");
  const base = entry === "reports" ? "/reports" : "/teachers/pay", search = earningsQueryString(query, entry);
  const periodLabel = query.period.view === "year" ? `${query.period.year} calendar year` : monthName(query.period.month);
  const year = query.period.view === "year" ? query.period.year : Number(query.period.month.slice(0, 4));
  const month = query.period.view === "month" ? query.period.month : `${year}-${overview.todayMonth.slice(5)}`;
  const viewLink = (view: "month" | "year") => `${base}?${earningsQueryString({ ...query, period: view === "year" ? { view, year } : { view, month } }, entry)}`;
  function statementLink(teacherId: string, cell: EarningsCell) {
    if (entry === "reports") {
      const detail = new URLSearchParams(search); detail.set("detailTeacherId", teacherId); detail.set("detailMonth", cell.month); detail.set("focusMonth", cell.month);
      return `${base}?${detail}#earnings-statement`;
    }
    return `/teachers/${encodeURIComponent(teacherId)}?month=${cell.month}&tab=statement&returnTo=${encodeURIComponent(`${base}?${search}&focusMonth=${cell.month}`)}`;
  }
  function Cell({ id, name, cell }: { id: string; name: string; cell: EarningsCell }) {
    const link = cell.periodState !== "OUTSIDE_TEACHING_PERIOD" && (cell.periodState !== "FUTURE" || cell.earnings !== null);
    return <div className="space-y-1"><div className="whitespace-nowrap font-medium tabular-nums">{link ? <Link className="ops-link" href={statementLink(id, cell)} aria-label={`View ${name} earnings for ${monthName(cell.month)}: ${cellAmount(cell)}, ${cellStatus(cell)}`}>{cellAmount(cell)}</Link> : cellAmount(cell)}</div><p className="ops-note" title={cell.issues.join(" ")}>{cellStatus(cell)}</p></div>;
  }
  const exportQuery = new URLSearchParams(search); exportQuery.delete("section");
  return <>
    <PageHeader wide title={access.ownId ? "My earnings" : "Teacher earnings"} subtitle="Compare earned pay by month. Approved statements and previews stay distinct." actions={<div className="flex flex-wrap gap-2">{entry === "teachers" && !access.ownId && <Link className="ops-button-secondary" href="/teachers">Teachers</Link>}{access.canExport && <EarningsExportMenu query={exportQuery.toString()} />}</div>} />
    <div className="ops-page space-y-5 @container"><TeacherEarningsFocus key={`${base}?${search}:${query.focusMonth}`} month={query.focusMonth || overview.totals.includedPeriodRange?.from} />
      {entry === "reports" && <ReportNavigation items={reportSectionLinks({ section: "earnings", month, teacherId: query.teacherId }, true, canAccounts)} active="earnings" currentHref={`${base}?${search}`} />}
      <div className="flex flex-wrap items-end gap-4 bh-no-print">
        <nav className="ops-tabs" aria-label="Earnings view"><Link className="ops-tab" href={viewLink("month")} aria-current={query.period.view === "month" ? "page" : undefined}>Month</Link><Link className="ops-tab" href={viewLink("year")} aria-current={query.period.view === "year" ? "page" : undefined}>Year</Link></nav>
        <form method="get" action={base} className="flex w-full min-w-0 flex-wrap items-end gap-3 @min-[900px]:w-auto @min-[900px]:flex-1">
          {entry === "reports" && <input type="hidden" name="section" value="earnings" />}<input type="hidden" name="view" value={query.period.view} />
          {query.period.view === "year" ? <label className="ops-label" style={{ flex: "0 0 112px" }}>Calendar year<input className="ops-field w-28" aria-label="Earnings year" name="year" type="number" min="1900" max="9999" step="1" defaultValue={year} required /></label> : <label className="ops-label" style={{ flex: "0 0 224px" }}>Month<MonthYearPicker label="Earnings month" name="month" defaultValue={month} required /></label>}
          {!access.ownId && <><label className="ops-label" style={{ flex: "1 1 220px" }}>Find teacher<input className="ops-field" name="q" placeholder="Search teacher name" defaultValue={query.q} maxLength={100} /></label><label className="ops-label" style={{ flex: "1 1 192px" }}>Teacher<select className="ops-field" name="teacherId" defaultValue={query.teacherId}><option value="">All matching teachers</option>{read.teacherOptions.map(teacher => <option value={teacher.id} key={teacher.id}>{teacher.name}</option>)}</select></label></>}
          <button className="ops-button-secondary">View earnings</button>
        </form>
      </div>
      <section className="ops-card overflow-hidden" aria-label="Earnings overview">
        <div className="flex flex-wrap items-start justify-between gap-4 p-5 border-b border-border"><div><h2 className="text-lg font-semibold">{periodLabel}</h2><p className="ops-note">{access.ownId ? "Your linked teacher profile" : `${overview.rows.length} matching ${overview.rows.length === 1 ? "teacher" : "teachers"}`} · Earnings include any corrections</p><p className="ops-note">Parent money the teacher hands over or keeps doesn’t reduce what they earned.</p></div><div className="space-y-1"><p className="ops-note">{rangeLabel(overview.totals)} · {overview.totals.previewCellCount ? "includes previews" : "approved amounts"}</p><p className="text-2xl font-semibold tabular-nums">{totalAmount(overview.totals)}</p>{!overview.totals.complete && overview.totals.includedPeriodRange && <p className="ops-note">Known subtotal {formatRM(overview.totals.knownSubtotal)} · review missing amounts</p>}</div></div>
        {!overview.rows.length ? <div className="p-8 space-y-3"><p className="text-sm">{query.q || query.teacherId ? "No teachers match this period and filter." : "No teaching periods or saved statements in this view."}</p>{!access.ownId && (query.q || query.teacherId) && <Link className="ops-link" href={`${base}?${earningsQueryString({ ...query, q: "", teacherId: "" }, entry)}`}>Clear teacher filters</Link>}</div> : query.period.view === "month" ? <>
          <div className="ops-scroll hidden @min-[650px]:block"><table className="ops-table ops-table-stack"><thead><tr><th scope="col">Teacher</th><th scope="col">Earned</th><th scope="col">How it’s worked out / status</th></tr></thead><tbody>{overview.rows.map(row => <tr key={row.teacherId} id={`earnings-${row.teacherId}`} data-earnings-teacher={row.teacherId} tabIndex={-1}><th scope="row" className="text-left font-medium">{row.teacherName}</th><td><Cell id={row.teacherId} name={row.teacherName} cell={row.cells[0]} /></td><td className="text-sm">{row.cells[0].issues.length ? row.cells[0].issues.join(" ") : row.cells[0].basis === "APPROVED" ? "Saved statement plus explicit adjustments" : "Current dated pay rules"}</td></tr>)}</tbody></table></div>
          <div className="divide-y divide-border @min-[650px]:hidden">{overview.rows.map(row => <div key={row.teacherId} id={`earnings-mobile-${row.teacherId}`} data-earnings-teacher={row.teacherId} tabIndex={-1} className="p-5 space-y-3"><h3 className="font-medium">{row.teacherName}</h3><Cell id={row.teacherId} name={row.teacherName} cell={row.cells[0]} /></div>)}</div>
        </> : <>
          <div className="hidden @min-[900px]:block"><div className="ops-scroll max-h-[65vh]" role="region" aria-label="Annual teacher earnings table" data-earnings-matrix tabIndex={0}><table className="ops-table min-w-[1400px]"><thead className="sticky top-0 z-20"><tr><th scope="col" className="sticky left-0 z-30 w-48">Teacher</th>{overview.months.map(value => <th scope="col" key={value} data-earnings-month={value} className="text-right">{MONTHS[Number(value.slice(5)) - 1]}{value === overview.todayMonth && <span className="block font-normal">In progress</span>}</th>)}<th scope="col" className="sticky right-0 z-30 text-right">Applicable total</th></tr></thead><tbody>{overview.rows.map(row => <tr key={row.teacherId} id={`earnings-${row.teacherId}`} data-earnings-teacher={row.teacherId} tabIndex={-1}><th scope="row" className="sticky left-0 z-10 bg-surface text-left font-medium">{row.teacherName}</th>{row.cells.map(cell => <td key={cell.month} className="text-right align-top" style={{ minWidth: 88, padding: "12px 10px" }}><Cell id={row.teacherId} name={row.teacherName} cell={cell} /></td>)}<td className="sticky right-0 z-10 bg-surface text-right font-semibold tabular-nums"><p>{totalAmount(row.totals)}</p><p className="ops-note font-normal">{rangeLabel(row.totals)}</p>{!row.totals.complete && row.totals.includedPeriodRange && <p className="ops-note font-normal">Known {formatRM(row.totals.knownSubtotal)}</p>}</td></tr>)}</tbody><tfoot><tr><th scope="row" className="sticky left-0 z-10 bg-surface-soft text-left">All filtered teachers</th>{overview.monthTotals.map(total => <td key={total.month} className="text-right font-semibold tabular-nums" style={{ minWidth: 88, padding: "12px 10px" }}>{totalAmount(total)}</td>)}<td className="sticky right-0 z-10 bg-surface-soft text-right font-semibold tabular-nums">{totalAmount(overview.totals)}</td></tr></tfoot></table></div><p className="ops-note p-4">Scroll across the months; the teacher and total stay visible. Select a month amount to review its statement.</p></div>
          <div className="divide-y divide-border @min-[900px]:hidden">{overview.rows.map((row, index) => <details className="p-5" key={row.teacherId} open={index === 0} id={`earnings-mobile-${row.teacherId}`} data-earnings-teacher={row.teacherId} tabIndex={-1}><summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 font-medium"><span>{row.teacherName}</span><span className="tabular-nums">{totalAmount(row.totals)}</span></summary><p className="ops-note mt-3">{rangeLabel(row.totals)}{!row.totals.complete && row.totals.includedPeriodRange ? ` · Known subtotal ${formatRM(row.totals.knownSubtotal)}` : ""}</p><dl className="mt-3 divide-y divide-border">{row.cells.map(cell => <div key={cell.month} className="flex items-start justify-between gap-4 py-3"><dt className="text-sm">{monthName(cell.month)}</dt><dd className="text-right"><Cell id={row.teacherId} name={row.teacherName} cell={cell} /></dd></div>)}</dl></details>)}</div>
        </>}
      </section>
      {read.detail && <ReadOnlyEarningsStatement read={read} back={`${base}?${search}&focusMonth=${read.detail.month}#earnings-${read.detail.teacherId}`} />}
      <details className="ops-card p-5"><summary className="cursor-pointer text-sm font-medium">Earnings basis & totals</summary><div className="space-y-2 pt-4"><p className="ops-note">Approved months keep the amount that was approved, plus any corrections. Months not yet approved use the teacher’s current salary or commission rules. Attendance and parent payments don’t change the calculation.</p><p className="ops-note">Future and outside-teaching-period months are excluded from totals. A saved future statement remains visible with its future status. Missing applicable amounts make totals incomplete; valid zero earnings remain RM 0.</p><p className="ops-note">Approved {formatRM(overview.totals.approvedSubtotal)} · Preview {formatRM(overview.totals.previewSubtotal)}. Exports include all matching teachers and the same status/completeness fields.</p></div></details>
    </div>
  </>;
}

function EarningsExportMenu({ query }: { query: string }) {
  return <details className="relative bh-no-print"><summary className="ops-button-secondary cursor-pointer list-none">Export</summary><div className="absolute right-0 z-40 mt-2 flex min-w-40 flex-col gap-1 rounded-lg border border-border bg-surface p-2"><a className="ops-tab" href={`/api/teachers/earnings/export?${query}&format=xlsx`}>Excel</a><a className="ops-tab" href={`/api/teachers/earnings/export?${query}&format=csv`}>CSV</a><a className="ops-tab" href={`/api/teachers/earnings/export?${query}&format=pdf`}>PDF</a><Link className="ops-tab" href={`/teachers/pay/print?${query}`} target="_blank">Print</Link></div></details>;
}

function ReadOnlyEarningsStatement({ read, back }: { read: TeacherEarningsRead; back: string }) {
  const detail = read.detail!;
  return <section id="earnings-statement" className="ops-card p-5 space-y-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">{detail.teacherName} · {monthName(detail.month)}</h2><p className="ops-note">Earnings statement (view only) · {cellStatus(detail)}</p></div><Link className="ops-link text-sm" href={back}>Back to earnings overview</Link></div><dl className="max-w-xl space-y-3 text-sm"><div className="flex justify-between gap-3"><dt>{detail.mode === "SALARY" ? "Monthly salary" : "Calculated earnings"}</dt><dd className="tabular-nums">{detail.gross === null ? "Unavailable" : formatRM(detail.gross)}</dd></div><div className="flex justify-between gap-3"><dt>Corrections</dt><dd className="tabular-nums">{detail.adjustment === null ? "Unavailable" : formatRM(detail.adjustment)}</dd></div><div className="flex justify-between gap-3 border-t border-border pt-3 font-semibold"><dt>Total earnings</dt><dd className="tabular-nums">{cellAmount(detail)}</dd></div></dl>{detail.issues.map(issue => <p className="ops-note" key={issue}>{issue}</p>)}{detail.adjustments.map((item, i) => <p className="ops-note" key={i}>{formatRM(item.amount)} · {item.reason}</p>)}<p className="ops-note">Collections held and payout offsets are separate from this earned amount.</p></section>;
}

export function TeacherEarningsPrint({ read, organization }: { read: TeacherEarningsRead; organization: string }) {
  const { overview } = read;
  return <article className="ops-report bh-print-area space-y-6"><header><p className="text-sm text-muted">{organization}</p><h1 className="mt-1 text-2xl font-semibold">Teacher earnings · {overview.input.view === "year" ? `${overview.input.year} calendar year` : monthName(overview.input.month)}</h1><p className="ops-note mt-2">{rangeLabel(overview.totals)} · {overview.rows.length} matching {overview.rows.length === 1 ? "teacher" : "teachers"} · {overview.totals.previewCellCount ? "includes previews" : "approved amounts"}</p><p className="mt-2 font-semibold">Applicable total: {totalAmount(overview.totals)}</p>{!overview.totals.complete && overview.totals.includedPeriodRange && <p className="ops-note">Known subtotal: {formatRM(overview.totals.knownSubtotal)}</p>}</header>{!overview.rows.length && <p>No teaching periods or saved statements match these filters.</p>}{overview.rows.map(row => <section key={row.teacherId} className="space-y-2 break-inside-avoid"><h2 className="font-semibold">{row.teacherName}</h2><table className="ops-table ops-table-stack"><thead><tr><th>Month</th><th>Earnings</th><th>Basis / status</th></tr></thead><tbody>{row.cells.map(cell => <tr key={cell.month}><td>{monthName(cell.month)}</td><td className="tabular-nums">{cellAmount(cell)}</td><td>{cellStatus(cell)}{cell.issues.length > 0 && <p>{cell.issues.join(" ")}</p>}</td></tr>)}</tbody></table><p className="ops-note">{rangeLabel(row.totals)} · Total {totalAmount(row.totals)} · Known {formatRM(row.totals.knownSubtotal)}</p></section>)}<footer className="space-y-2"><p className="ops-note">Earned pay includes corrections. Parent money kept from a payout doesn’t reduce earnings. Future and outside-teaching-period cells are excluded from totals; missing applicable values make totals incomplete.</p><p className="ops-note">Approved {formatRM(overview.totals.approvedSubtotal)} · Preview {formatRM(overview.totals.previewSubtotal)}. Generated {new Date(read.generatedAt).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur" })} MYT.</p></footer></article>;
}
