import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, hasPermission } from "@/lib/auth";
import { FEATURES } from "@/config/features";
import { PageHeader } from "@/components/PageHeader";
import { MonthCycle, SettleList } from "@/components/operations/ToSettle";
import { studentsToSettle, studentActivityToday, monthName } from "@/lib/to-settle";
import { currentMonth, currentDate } from "@/lib/teacher-calculation";
import { formatRM } from "@/lib/format";
import { NewRemarksCard } from "@/components/students/NewRemarksCard";

export default async function StudentsToSettlePage() {
  if (!FEATURES.students) notFound();
  const user = await requireUser();
  if (user.role === "TEACHER") notFound();
  const month = currentMonth();
  const data = await studentsToSettle(user, month);
  const activity = data.can.accounts ? await studentActivityToday() : [];
  const dateLabel = new Intl.DateTimeFormat("en-MY", { timeZone: "Asia/Kuala_Lumpur", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${currentDate()}T12:00:00+08:00`));
  const c = data.cycle;
  const count = data.items.length;
  const [canCreate, canImport] = await Promise.all([hasPermission(user, "student.create"), hasPermission(user, "student.import")]);

  return <>
    <PageHeader wide title="Students" subtitle={`${dateLabel} · ${count ? `${count} ${count === 1 ? "thing needs" : "things need"} settling` : "Nothing needs settling right now"}`} />
    <div className="ops-page space-y-5">
      {(data.can.monthly || data.can.outstanding) && <MonthCycle label={`${monthName(month)} so far`} stages={[
        ...(data.can.monthly ? [{ title: "Billed", link: { href: `/invoices/monthly?month=${month}`, text: "Monthly billing" }, figure: c.invoiced, of: `of ${c.enrolled} students invoiced for ${monthName(month)}`, total: c.enrolled,
          segments: [{ value: c.invoiced, tone: "brand" as const, label: `Invoiced ${c.invoiced}` }, { value: c.ready, tone: "warning" as const, label: `Ready ${c.ready}` }, { value: c.blocked, tone: "danger" as const, label: `Can’t bill ${c.blocked}` }] }] : []),
        ...(data.can.outstanding ? [{ title: "Collected", link: { href: "/invoices/outstanding", text: "Unpaid fees" }, figure: formatRM(c.collected), of: `of ${formatRM(c.billed)} billed for ${monthName(month)}`, total: c.billed,
          segments: [{ value: c.collected, tone: "success" as const, label: c.billed ? `Paid ${Math.round(c.collected / c.billed * 1000) / 10}%` : "Nothing billed yet" }, ...(c.owedThisMonth > 0 ? [{ value: 0, tone: "warning" as const, label: `Still owed ${formatRM(c.owedThisMonth)}` }] : [])] }] : []),
      ]} />}
      <div className="settle-cols">
        <SettleList items={data.items} clear={data.clear} empty="Billing, payments and student records are all up to date." />
        <div className="settle-rail">
          {data.can.accounts && <section className="ops-card" aria-labelledby="pay-title"><div className="settle-card-head"><h2 id="pay-title">Record a payment</h2></div>
            <form className="settle-card-body space-y-2" method="get" action="/invoices/monthly"><input type="hidden" name="view" value="payments" />
              <label className="ops-label" htmlFor="settle-find">Who paid?</label>
              <div className="flex gap-2"><input id="settle-find" className="ops-field" type="search" name="find" maxLength={80} required placeholder="Student, parent, phone or ID" /><button className="ops-button-primary shrink-0">Find</button></div>
              <p className="ops-note">The payment form opens with what they owe.</p></form></section>}
          <NewRemarksCard remarks={data.remarks} />
          {data.can.accounts && <section className="ops-card" aria-labelledby="today-title"><div className="settle-card-head"><h2 id="today-title">Today</h2><small>{activity.length ? `${activity.length} latest` : "Nothing yet"}</small></div>
            <div className="settle-card-body">{activity.length ? <ul className="settle-feed">{activity.map(a => <li key={a.id}><time>{a.time}</time><span>{a.studentName && a.studentId ? <><Link className="font-medium hover:text-brand-dark" href={`/students/${a.studentId}`}>{a.studentName}</Link> · </> : null}<span className="text-muted">{a.summary}</span></span></li>)}</ul>
              : <p className="ops-note">Payments, invoices and new students recorded today appear here.</p>}</div></section>}
          <section className="ops-card" aria-labelledby="quick-title"><div className="settle-card-head"><h2 id="quick-title">Quick actions</h2></div>
            <div className="settle-card-body flex flex-wrap gap-2">{canCreate && <Link className="ops-button-secondary" href="/students/new">Add student</Link>}{canImport && <Link className="ops-button-secondary" href="/students/import">Import from Excel</Link>}<Link className="ops-button-secondary" href="/students">All students</Link></div></section>
        </div>
      </div>
    </div>
  </>;
}
