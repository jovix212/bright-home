import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser, hasPermission } from "@/lib/auth";
import { FEATURES } from "@/config/features";
import { prisma } from "@/lib/db";
import { getOrgSettingsWithoutLogo } from "@/lib/org";
import { PageHeader } from "@/components/PageHeader";
import { CounterPayment } from "@/components/counter/CounterPayment";
import { findFamilies, familySlip, weekTakings, familiesTwoMonthsBehind, serviceMonth } from "@/lib/counter";
import { invoiceBalance, currentDate, currentMonth } from "@/lib/teacher-calculation";
import { formatRM, formatDateShort } from "@/lib/format";

const KL = "Asia/Kuala_Lumpur";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortMonth = (m: string) => `${MON[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const longMonth = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-MY", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function CounterPage({ searchParams }: { searchParams: Promise<{ q?: string; family?: string }> }) {
  if (!FEATURES.studentAccounts) notFound();
  const user = await requireUser();
  if (user.role === "TEACHER") notFound();
  if (!(await hasPermission(user, "account.manage"))) redirect("/students/to-settle");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const today = currentDate();

  const results = !sp.family && q ? await findFamilies(q) : [];
  const familyKey = sp.family || (results.length === 1 ? results[0].key : null);
  const [slip, week, behind, teachers, org] = await Promise.all([
    familyKey ? familySlip(familyKey) : null, weekTakings(), familiesTwoMonthsBehind(),
    prisma.teacher.findMany({ where: { OR: [{ endMonth: null }, { endMonth: { gt: currentMonth() } }] }, select: { id: true, name: true }, orderBy: { name: "asc" } }), getOrgSettingsWithoutLogo(),
  ]);
  const open = slip ? (await prisma.invoice.findMany({ where: { studentId: { in: slip.children.map(c => c.id) }, status: { notIn: ["DRAFT", "PAID"] } }, include: { items: true, allocations: true, student: { select: { name: true } } } }))
    .map(i => ({ id: i.id, studentId: i.studentId, studentName: i.student.name, month: serviceMonth(i.billingMonth, i.issueDate), issueDate: i.issueDate.toISOString(), due: invoiceBalance(i).due })).filter(i => i.due > 0) : [];
  const dateLabel = new Intl.DateTimeFormat("en-MY", { timeZone: KL, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${today}T12:00:00+08:00`));

  return <>
    <PageHeader wide title="Counter" actions={<p className="ctr-head-meta">{dateLabel} · <b>{formatRM(week.week)}</b> taken this week</p>} />
    <div className="ops-page space-y-6">
      {/* The wall calendar's week: today outlined, Sunday in red, money taken under each day. */}
      <ol className="ctr-week" aria-label="This week">
        {week.days.map(d => {
          const day = new Date(`${d.date}T12:00:00+08:00`);
          const name = day.toLocaleDateString("en-MY", { weekday: "short", timeZone: KL }).toUpperCase();
          return <li key={d.date} data-today={d.today || undefined} data-sunday={day.getUTCDay() === 0 || undefined} aria-current={d.today ? "date" : undefined}>
            <span className="ctr-dayname">{name}{d.today && <span className="ctr-today-tag"> · TODAY</span>}</span>
            <span className="ctr-daynum">{day.toLocaleDateString("en-MY", { day: "numeric", timeZone: KL })}</span>
            <span className="ctr-daytake">{d.past ? d.count ? <><b>{formatRM(d.total)}</b> {d.today ? "so far" : "taken"}</> : d.today ? "Nothing yet" : "Nothing taken" : ""}</span>
          </li>;
        })}
      </ol>

      <form className="ctr-search" action="/counter" role="search">
        <label htmlFor="ctr-q">Who’s at the counter?<span className="ctr-today-sum">{formatRM(week.days.find(d => d.today)?.total ?? 0)} taken today</span></label>
        <div><input id="ctr-q" name="q" type="search" defaultValue={slip ? "" : q} autoFocus={!slip} required minLength={2} maxLength={80} placeholder="Child, parent, phone or ID" autoComplete="off" />
          <button className="ops-button-primary">Find</button></div>
      </form>

      <div className="ctr-grid">
        <div className="ctr-main">
          {slip ? <section className="ctr-slip" aria-labelledby="ctr-family">
            <header>
              <div><h2 id="ctr-family">{slip.parentName || slip.children[0].name}</h2>
                <p>{slip.parentPhone} · {slip.children.length} {slip.children.length === 1 ? "child" : "children"}{slip.oldest && <> · oldest unpaid {longMonth(slip.oldest)}</>}</p></div>
              <div className="ctr-owes"><span>{slip.owes > 0 ? "Family owes" : slip.credit > 0 ? "In credit" : "Nothing owed"}</span><strong data-owed={slip.owes > 0 || undefined}>{formatRM(slip.owes > 0 ? slip.owes : slip.credit)}</strong>{slip.owes > 0 && slip.credit > 0 && <small className="block text-xs text-muted">{formatRM(slip.credit)} credit held</small>}</div>
            </header>
            {slip.children.map(c => <div className="ctr-child" key={c.id}>
              <h3><Link href={`/students/${c.id}?tab=account`}>{c.name}</Link><span>{[c.code, c.level].filter(Boolean).join(" · ")}</span></h3>
              <ul className="ctr-months">{c.months.map(m => <li key={m.month} data-state={m.state}>
                <span className="ctr-month">{shortMonth(m.month)}</span>
                <span className="ctr-month-sum">{m.state === "none" ? "Not billed" : m.state === "paid" ? <>{formatRM(m.amount)} paid{m.paidOn && ` ${formatDateShort(m.paidOn).replace(/ \d{4}$/, "")}`}</> : <>{formatRM(m.due)} owed{m.state === "part" && ` of ${formatRM(m.amount)}`}</>}</span>
              </li>)}</ul>
              <p className="ctr-child-owes"><span>{c.owes > 0 || c.credit <= 0 ? "Still owes" : "Credit for the next invoice"}</span><strong data-owed={c.owes > 0 || undefined}>{formatRM(c.owes > 0 || c.credit <= 0 ? c.owes : c.credit)}</strong></p>
              {c.owes > 0 && c.credit > 0 && <p className="ops-note">{formatRM(c.credit)} credit held, not yet used on an invoice.</p>}
            </div>)}
          </section>
          : q && !results.length ? <p className="ctr-empty">No child, parent or phone matches “{q}”. Check the spelling, or try the mobile number.</p>
          : results.length > 1 ? <section className="ctr-results" aria-labelledby="ctr-results-title">
            <h2 id="ctr-results-title">{results.length} families match “{q}”</h2>
            <ul>{results.map(f => <li key={f.key}><Link href={`/counter?family=${encodeURIComponent(f.key)}`}><strong>{f.parentName || f.children[0]}</strong><span>{f.parentPhone} · {f.children.join(", ")}</span><b data-owed={f.owes > 0 || undefined}>{f.owes > 0 ? `${formatRM(f.owes)} owed` : "Nothing owed"}</b></Link></li>)}</ul>
          </section>
          : <p className="ctr-empty">Type a child’s name, a parent, a mobile number or a student ID. The family’s months and balance appear here.</p>}

          <section className="ctr-behind" aria-labelledby="ctr-behind-title">
            <h2 id="ctr-behind-title">Overdue by 2 months or more</h2>
            {behind.length ? <ul>{behind.map(f => <li key={f.key}><Link href={`/counter?family=${encodeURIComponent(f.key)}`}><span><strong>{f.parentName || f.children[0]}</strong> · {f.children.join(", ")}</span><span className="ctr-behind-months">{f.months.map(shortMonth).join(", ")}</span><b>{formatRM(f.owes)}</b></Link></li>)}</ul>
              : <p className="ops-note">No family is two months or more overdue.</p>}
          </section>
        </div>

        <aside className="ctr-side">
          {slip && <CounterPayment key={slip.key} familyKey={slip.key} owes={slip.owes} open={open} teachers={teachers} today={today} centreName={org.name} parentPhone={slip.parentPhone} requestKey={crypto.randomUUID()} names={Object.fromEntries(slip.children.map(c => [c.id, c.name]))} />}
          <section className="ctr-today" aria-labelledby="ctr-today-title">
            <h2 id="ctr-today-title">Taken today<span className="tabular-nums">{formatRM(week.today.reduce((s, p) => s + p.amount, 0))}</span></h2>
            {week.today.length ? <ul>{week.today.map(p => <li key={p.id}><time>{p.time}</time><Link href={`/payments/${p.id}`}>{p.name}</Link><span>{p.method}</span><b className="tabular-nums">{formatRM(p.amount)}</b></li>)}</ul>
              : <p className="ops-note">Payments taken today appear here.</p>}
          </section>
        </aside>
      </div>
    </div>
  </>;
}
