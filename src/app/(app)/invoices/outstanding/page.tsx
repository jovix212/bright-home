import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { PageHeader } from "@/components/PageHeader";
import { formatMonthShort, formatRM } from "@/lib/format";
import { invoiceBalance, currentMonth, roundMoney } from "@/lib/teacher-calculation";
import { eligibleMonth } from "@/lib/tuition-calculation";
import { AGE_BUCKETS, AGE_LABELS, AGE_TONES, BEHIND_FILTER, ageBucket, familiesBehind, familyKey, isAgeBucket, type AgeBucket } from "@/lib/outstanding";
import { StatusPill } from "@/components/students/StudentLifecycle";
import { AutoSubmitForm } from "@/components/operations/AutoSubmitForm";
import { PhoneFilters } from "@/components/PhoneFilters";
import { phoneKey } from "@/lib/student-lifecycle";

function dateMonth(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit" }).format(d).slice(0, 7);
}

export default async function OutstandingPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  requireFeature("studentAccounts");
  const user = await requireUser();
  const teacher = user.role === "TEACHER";
  let ownTeacherId: string | null = null;
  if (teacher) {
    if (!(await hasPermission(user, "student.outstanding.view"))) notFound();
    ownTeacherId = (await prisma.teacher.findUnique({ where: { userId: user.id } }))?.id ?? null;
    if (!ownTeacherId) notFound();
  } else if (!(await hasPermission(user, "student.outstanding.view")) && !(await hasPermission(user, "account.manage")) && !(await hasPermission(user, "report.view"))) notFound();
  const sp = await searchParams;
  const month = currentMonth();
  const canRecord = !teacher && await hasPermission(user, "account.manage");
  const bucket = isAgeBucket(sp.age) ? sp.age : "";
  const behindOnly = sp.age === BEHIND_FILTER;
  const teacherId = ownTeacherId ?? (sp.teacherId || "");
  const subjectId = sp.subjectId || "";
  const q = (sp.q ?? "").trim().slice(0, 80);
  // A mobile typed any way ("0111001002", "+60 11-1100 1002") matches the stored family key.
  const qDigits = /^[\d\s+()-]+$/.test(q) ? phoneKey(q) : "";

  const [invoices, teachers, subjects] = await Promise.all([
    prisma.invoice.findMany({
      where: { status: { notIn: ["DRAFT", "PAID"] }, ...(q ? { student: { OR: [{ name: { contains: q, mode: "insensitive" } }, { parentName: { contains: q, mode: "insensitive" } }, { parentPhone: { contains: q } }, ...(qDigits.length >= 3 ? [{ phoneKey: { contains: qDigits } }] : []), { studentCode: { equals: q, mode: "insensitive" } }] } } : {}) },
      include: { items: { select: { amount: true, enrollment: { select: { subjectId: true } } } }, allocations: { select: { amount: true } },
        student: { select: { id: true, name: true, studentCode: true, phoneKey: true, parentName: true, parentPhone: true, status: true,
          enrollments: { select: { subjectId: true, startMonth: true, endMonth: true, subject: { select: { name: true } }, teachingAssignments: { select: { teacherId: true, startMonth: true, endMonth: true, teacher: { select: { name: true } } } } } } } } },
    }),
    teacher ? Promise.resolve([]) : prisma.teacher.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.subject.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  type Row = { student: (typeof invoices)[number]["student"]; months: { month: string; invoiceId: string; number: number; due: number; bucket: AgeBucket }[]; total: number; teachers: string[] };
  const byStudent = new Map<string, Row>();
  for (const inv of invoices) {
    const b = invoiceBalance(inv);
    if (b.due <= 0) continue;
    const service = inv.billingMonth ?? dateMonth(inv.issueDate);
    const s = inv.student;
    // Teacher scope: students this teacher taught in that service month (or now).
    const taught = (tid: string) => s.enrollments.some(e => e.teachingAssignments.some(a => a.teacherId === tid && (eligibleMonth(a.startMonth, a.endMonth, service) || eligibleMonth(a.startMonth, a.endMonth, month))));
    if (teacherId && !taught(teacherId)) continue;
    if (subjectId && !inv.items.some(i => i.enrollment?.subjectId === subjectId) && !s.enrollments.some(e => e.subjectId === subjectId && eligibleMonth(e.startMonth, e.endMonth, service))) continue;
    const ageB = ageBucket(service, month);
    if (bucket && ageB !== bucket) continue;
    const row = byStudent.get(s.id) ?? { student: s, months: [], total: 0, teachers: [...new Set(s.enrollments.flatMap(e => e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, month)).map(a => a.teacher.name)))] };
    row.months.push({ month: service, invoiceId: inv.id, number: inv.number, due: b.due, bucket: ageB });
    row.total = roundMoney(row.total + b.due);
    byStudent.set(s.id, row);
  }
  // "2 months or more" keeps whole families: every child and every unpaid month
  // of a family that has at least one month two or more months behind.
  const behindFamilies = behindOnly ? new Set(familiesBehind([...byStudent.values()].flatMap(r => r.months.map(m => ({ family: familyKey(r.student), month: m.month, due: m.due }))), month).lines.map(l => l.family)) : null;
  const rows = [...byStudent.values()].filter(r => !behindFamilies || behindFamilies.has(familyKey(r.student)))
    .map(r => ({ ...r, months: r.months.sort((a, b) => a.month.localeCompare(b.month)) }));
  // Siblings sit together under one family line, families oldest debt first.
  const familyMap = new Map<string, typeof rows>();
  for (const r of rows) familyMap.set(familyKey(r.student), [...(familyMap.get(familyKey(r.student)) ?? []), r]);
  const families = [...familyMap.values()].map(children => {
    const kids = children.sort((a, b) => a.months[0].month.localeCompare(b.months[0].month) || b.total - a.total);
    return { key: familyKey(kids[0].student), children: kids, oldest: kids[0].months[0].month, total: roundMoney(kids.reduce((s, k) => s + k.total, 0)) };
  }).sort((a, b) => a.oldest.localeCompare(b.oldest) || b.total - a.total);
  const totals = Object.fromEntries(AGE_BUCKETS.map(k => [k, roundMoney(rows.flatMap(r => r.months).filter(m => m.bucket === k).reduce((s, m) => s + m.due, 0))])) as Record<AgeBucket, number>;
  const grand = roundMoney(rows.reduce((s, r) => s + r.total, 0));
  const link = (extra: Record<string, string>) => { const p = new URLSearchParams({ ...(q ? { q } : {}), ...(teacherId && !teacher ? { teacherId } : {}), ...(subjectId ? { subjectId } : {}), ...(bucket || behindOnly ? { age: bucket || BEHIND_FILTER } : {}), ...extra }); for (const [k, v] of [...p]) if (!v) p.delete(k); return `/invoices/outstanding?${p}`; };

  return <>
    <PageHeader wide title={teacher ? "Unpaid months · my students" : "Unpaid fees"}
      subtitle={teacher ? "Students you teach who still have unpaid months, so you can remind parents." : "Who still owes, and for which months. Oldest first."}
      actions={teacher ? undefined : <Link className="ops-button-secondary" href="/invoices">Find an invoice or receipt</Link>} />
    <div className="ops-page space-y-5">
      <nav className="ops-status-strip" aria-label="Filter by age">
        <Link href={link({ age: "" })} aria-current={!bucket && !behindOnly ? "true" : undefined}><span>All unpaid</span><strong>{formatRM(grand)}</strong></Link>
        {AGE_BUCKETS.map(k => <Link key={k} href={link({ age: k })} aria-current={bucket === k ? "true" : undefined} data-tone={totals[k] > 0 ? AGE_TONES[k] : undefined}><span>{AGE_LABELS[k]}</span><strong>{formatRM(totals[k])}</strong></Link>)}
      </nav>
      <PhoneFilters active={[q, !teacher && teacherId, subjectId].filter(Boolean).length}><AutoSubmitForm className="ops-card p-4"><div className="ops-filter-row">
        {(bucket || behindOnly) && <input type="hidden" name="age" value={bucket || BEHIND_FILTER} />}
        <label className="ops-label ops-filter-search">Student or parent<span className="flex gap-2"><input className="ops-field" type="search" name="q" defaultValue={q} placeholder="Name or mobile" /><button className="ops-button-secondary">Search</button></span></label>
        {!teacher && <label className="ops-label">Teacher<select className="ops-field" name="teacherId" defaultValue={teacherId}><option value="">All teachers</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
        <label className="ops-label">Subject<select className="ops-field" name="subjectId" defaultValue={subjectId}><option value="">All subjects</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      </div></AutoSubmitForm></PhoneFilters>
      <section className="ops-card overflow-hidden">
        <h2 className="ops-card-title">{behindOnly
          ? <>{families.length} {families.length === 1 ? "family owes" : "families owe"} for 2 months or more · {formatRM(roundMoney(families.reduce((s, f) => s + f.total, 0)))}</>
          : <>{rows.length} student{rows.length === 1 ? "" : "s"} with unpaid months</>}
          <span className="ops-note">{behindOnly ? <>Whole family balance, oldest first · <Link className="ops-link" href={link({ age: "" })}>Show everyone who owes</Link></> : "Oldest first · brothers and sisters together"}</span></h2>
        <div className="ops-scroll"><table className="ops-table ops-table-stack ops-table-rows"><thead><tr><th>Student</th><th>Parent</th>{!teacher && <th>Teacher</th>}<th>Unpaid months</th><th className="text-right">Owes</th>{canRecord && <th />}</tr></thead><tbody>
          {families.map(f => <Fragment key={f.key}>
          {f.children.length > 1 && <tr className="ops-family-group"><td colSpan={teacher ? 4 : canRecord ? 6 : 5}>
            <span className="font-medium">{f.children[0].student.parentName || "Family"}</span>
            <span className="ops-note"> · {f.children[0].student.parentPhone} · {f.children.length} children · {formatRM(f.total)} together</span>{canRecord && <Link className="ops-button-secondary ops-family-pay" href={`/counter?family=${encodeURIComponent(f.key)}`}>Take family payment</Link>}</td></tr>}
          {f.children.map(r => <tr key={r.student.id} data-sibling={f.children.length > 1 ? "true" : undefined}>
            <td>{teacher ? <span className="font-medium">{r.student.name}</span> : <Link className="ops-link font-medium" href={`/students/${r.student.id}?tab=account`}>{r.student.name}</Link>}<span className="block ops-note">{r.student.studentCode}{f.children.length === 1 && <span className="bh-phone-only-inline"> · {r.student.parentName} · <span className="ops-phone">{r.student.parentPhone}</span></span>}</span>{r.student.status !== "ACTIVE" && <span className="mt-1 inline-block"><StatusPill status={r.student.status} /></span>}</td>
            <td data-label="Parent" data-card-hide="">{r.student.parentName}<span className="block ops-note">{r.student.parentPhone}</span></td>
            {!teacher && <td className="text-sm" data-label="Teacher">{r.teachers.join(", ") || <span className="text-muted">—</span>}</td>}
            <td data-label="Unpaid months"><div className="flex flex-wrap gap-1.5">{r.months.map(m => teacher
              ? <span key={m.invoiceId} className="ops-pill" data-tone={AGE_TONES[m.bucket]} title={`${formatRM(m.due)} unpaid`}>{formatMonthShort(m.month)}</span>
              : <Link key={m.invoiceId} href={`/invoices/${m.invoiceId}`} className="ops-pill" data-tone={AGE_TONES[m.bucket]} title={`Invoice #${m.number} · ${formatRM(m.due)} unpaid`}>{formatMonthShort(m.month)} · {formatRM(m.due)}</Link>)}</div></td>
            <td className="text-right tabular-nums font-semibold text-[var(--calendar-red)]" data-card-aside="">{formatRM(r.total)}</td>
            {canRecord && <td className="text-right" data-card-hide={f.children.length > 1 ? "" : undefined}><Link className="ops-button-secondary whitespace-nowrap" href={`/counter?family=${encodeURIComponent(familyKey(r.student))}`}>Take payment</Link></td>}
          </tr>)}
          </Fragment>)}
          {!rows.length && <tr><td colSpan={teacher ? 4 : canRecord ? 6 : 5} className="ops-empty">Nobody owes fees for these filters.</td></tr>}
        </tbody></table></div>
      </section>
      <p className="ops-note">How overdue a month is counts from the month the lessons were for. Partly paid months show what’s left to pay.</p>
    </div>
  </>;
}
