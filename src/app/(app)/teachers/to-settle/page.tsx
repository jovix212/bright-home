import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { PageHeader } from "@/components/PageHeader";
import { MonthCycle, SettleList } from "@/components/operations/ToSettle";
import { PeriodFilter } from "@/components/operations/PeriodFilter";
import { teachersToSettle, centreHeadcount, classesThisWeek, monthName } from "@/lib/to-settle";
import { currentMonth, shiftMonth } from "@/lib/teacher-calculation";
import { validMonth } from "@/lib/tuition-calculation";
import { formatRM, formatDateShort } from "@/lib/format";

export default async function TeachersToSettlePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  requireFeature("teachers");
  const user = await requireUser();
  if (user.role === "TEACHER" || !(await hasPermission(user, "teacher.view"))) notFound();
  const sp = await searchParams;
  const thisMonth = currentMonth();
  // Pay is settled after a month ends, so the default is last month.
  const payMonth = validMonth(sp.month ?? "") ? sp.month! : shiftMonth(thisMonth, -1);
  const [data, headcount, week, canAssign, canManage] = await Promise.all([
    teachersToSettle(user, payMonth, thisMonth), centreHeadcount(thisMonth), classesThisWeek(),
    hasPermission(user, "teacher.assign"), hasPermission(user, "teacher.manage"),
  ]);
  const c = data.cycle, count = data.items.length;
  const projected = payMonth > thisMonth, running = payMonth === thisMonth;

  return <>
    <PageHeader wide title="Teachers to settle" subtitle={`${monthName(payMonth)} pay · ${projected ? "this month hasn’t started, so pay can’t be approved yet" : running ? `month still running · ${count} ${count === 1 ? "thing" : "things"} open` : count ? `${count} ${count === 1 ? "thing needs" : "things need"} settling` : "nothing needs settling"}`}
      actions={<PeriodFilter month={payMonth} />} />
    <div className="ops-page space-y-5">
      <MonthCycle label={`${monthName(payMonth)} pay so far`} stages={[
        { title: "Approved", link: { href: `/teachers?month=${payMonth}`, text: "Teachers & pay" }, figure: c.approved, of: `of ${c.teachers} statements approved`, total: c.teachers,
          segments: [{ value: c.approved, tone: "brand", label: `Approved ${c.approved}` }, { value: 0, tone: "warning", label: `To approve ${c.toApprove} · ${formatRM(c.toApproveSum)}` }] },
        { title: "Paid out", link: { href: `/teachers?month=${payMonth}&pay=unpaid`, text: "Record payouts" }, figure: formatRM(c.paidOut), of: `of ${formatRM(c.earned)} earned`, total: c.earned,
          segments: [{ value: c.paidOut, tone: "success", label: `Paid ${c.paid} ${c.paid === 1 ? "teacher" : "teachers"}` }, { value: 0, tone: "warning", label: `Waiting ${c.teachers - c.paid}` }] },
      ]} />
      <div className="settle-cols" data-short={data.items.length < 4 || undefined}>
        <SettleList items={data.items} clear={data.clear} empty={projected ? "Pay for this month can be approved once the month ends." : "Every statement for this month is approved and paid."} />
        <div className="settle-rail">
          <section className="ops-card" aria-labelledby="headcount-title"><div className="settle-card-head"><h2 id="headcount-title">Students taught</h2><small>{monthName(headcount.prev).split(" ")[0]} → {monthName(headcount.month).split(" ")[0]}</small></div>
            <div className="settle-card-body"><p className="settle-eq">
              <Link className="big" href={`/teachers/movement?month=${headcount.prev}`}>{headcount.opening}</Link>
              <Link className="plus" href={`/teachers/movement?month=${headcount.month}`}>+{headcount.joined} new</Link>
              <Link className="minus" href={`/teachers/movement?month=${headcount.month}`}>{headcount.left ? `−${headcount.left}` : "0"} left</Link>
              <span className="op">=</span><Link className="big" href={`/teachers/movement?month=${headcount.month}`}>{headcount.closing}</Link></p>
              <p className="ops-note mt-2">Each student counts once, however many subjects they take. Open a teacher’s headcount for names, dates and reasons.</p></div></section>
          <section className="ops-card" aria-labelledby="classes-title"><div className="settle-card-head"><h2 id="classes-title">Classes recorded this week</h2><small>{weekLabel(week.from, week.to)}</small></div>
            <div className="settle-card-body">{week.sessions.length ? week.sessions.map(s => <Link key={s.id} href={`/attendance/${s.id}`} className="settle-row hover:text-brand-dark"><span className="min-w-0"><span className="block font-medium">{s.taughtBy.name} · {s.feePlan.label}</span><span className="block text-sm text-muted">{formatDateShort(s.date)}</span></span>
              <b className="ops-pill" data-tone={s.status === "CANCELLED" ? undefined : s.marked ? (s.attended / s.marked >= 0.8 ? "success" : "warning") : "warning"}>{s.status === "CANCELLED" ? "Cancelled" : s.marked ? `${s.attended} of ${s.marked}` : "Not marked"}</b></Link>)
              : <p className="ops-note">No classes recorded yet this week. <Link className="ops-link" href="/attendance">Record a class</Link></p>}</div></section>
          {(canManage || canAssign) && <section className="ops-card" aria-labelledby="tquick-title"><div className="settle-card-head"><h2 id="tquick-title">Quick actions</h2></div>
            <div className="settle-card-body flex flex-wrap gap-2">{canManage && <Link className="ops-button-secondary" href={`/teachers?month=${thisMonth}&add=1#add-teacher`}>Add teacher</Link>}{canAssign && <Link className="ops-button-secondary" href={`/teachers/assignments?month=${thisMonth}`}>Assign students</Link>}</div></section>}
        </div>
      </div>
    </div>
  </>;
}

function weekLabel(from: string, to: string) {
  const day = (d: string) => Number(d.slice(8, 10));
  const mon = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-MY", { month: "short", timeZone: "UTC" }).replace("Sept", "Sep");
  return from.slice(0, 7) === to.slice(0, 7) ? `${day(from)}–${day(to)} ${mon(to)}` : `${day(from)} ${mon(from)} – ${day(to)} ${mon(to)}`;
}
