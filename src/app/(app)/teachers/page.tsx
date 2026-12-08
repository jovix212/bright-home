import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/auth";
import { teacherViewer } from "@/lib/teacher-access";
import { teacherInclude, teacherMonth } from "@/lib/teacher-service";
import { currentMonth, shiftMonth } from "@/lib/teacher-calculation";
import { validMonth, eligibleMonth } from "@/lib/tuition-calculation";
import { formatRM, formatBillingMonth, formatDateShort } from "@/lib/format";
import { sharedSubjectNames } from "@/lib/subject-names";
import { PageHeader } from "@/components/PageHeader";
import { PeriodFilter } from "@/components/operations/PeriodFilter";
import { teacherPayState, type PayState } from "@/lib/to-settle";
import { ActionForm } from "@/components/operations/ActionForm";
import { SelectAllBox } from "@/components/operations/SelectAllBox";
import { approveTeacherStatements } from "@/app/actions/teachers";
import { TeacherProfileForm } from "@/components/operations/TeacherProfileForm";

export default async function TeachersPage({ searchParams }: { searchParams: Promise<{ month?: string; account?: string; add?: string; pay?: string }> }) {
  const access = await teacherViewer();
  const sp = await searchParams;
  if (access.ownId) redirect(`/teachers/${access.ownId}?month=${validMonth(sp.month ?? "") ? sp.month! : currentMonth()}`);
  // Staff open on the last finished month: that is the one whose pay can be approved.
  const month = validMonth(sp.month ?? "") ? sp.month! : shiftMonth(currentMonth(), -1);
  const canManageLogin = await hasPermission(access.user, "user.manage");
  const [teachers, pendingAccounts, subjects] = await Promise.all([
    prisma.teacher.findMany({ include: teacherInclude, orderBy: { name: "asc" } }),
    access.canManage && canManageLogin ? prisma.user.findMany({ where: { role: "TEACHER", teacherProfile: null }, select: { id: true, name: true, email: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
    access.canManage ? prisma.subject.findMany({ where: { active: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
  ]);
  const existingAccount = pendingAccounts.find(a => a.id === sp.account);
  const sharedNames = sharedSubjectNames([...subjects, ...teachers.flatMap(t => t.subjectTags.map(tag => ({ id: tag.subjectId, name: tag.subject.name })))]);
  const rows = teachers.filter(t => eligibleMonth(t.startMonth, t.endMonth, month)).map(t => {
    const now = teacherMonth(t, month);
    return { teacher: t, now };

  });
  const total = rows.reduce((s, r) => s + r.now.payable, 0), gaps = rows.filter(r => r.now.issues.length).length;
  // One pay state per teacher, in the order the month-end work happens.
  const future = month > currentMonth();
  const payState = (r: typeof rows[number]): PayState => teacherPayState(r.now, month, currentMonth());
  const counts = { setup: 0, approve: 0, unpaid: 0, paid: 0, running: 0, projected: 0 } as Record<PayState, number>, sums = { setup: 0, approve: 0, unpaid: 0, paid: 0, running: 0, projected: 0 } as Record<PayState, number>;
  for (const r of rows) { const st = payState(r); counts[st]++; sums[st] += r.now.payable; }
  const running = month === currentMonth();
  const filter = (["setup", "approve", "unpaid", "paid", "running"] as const).find(k => k === sp.pay) ?? null;
  // Rows follow the month-end order of work, so the tickable "To approve" rows sit together.
  const stateOrder: Record<PayState, number> = { setup: 0, approve: 1, unpaid: 2, paid: 3, running: 4, projected: 5 };
  const shown = (filter ? rows.filter(r => payState(r) === filter) : rows).slice().sort((a, b) => stateOrder[payState(a)] - stateOrder[payState(b)]);
  const payHref = (id: string) => `/teachers/${id}?month=${month}&tab=pay&section=earnings#teacher-statement`;
  const approvable = access.canStatements && month < currentMonth() ? shown.filter(r => payState(r) === "approve") : [];
  const filterHref = (key: string | null) => `/teachers?month=${month}${key ? `&pay=${key}` : ""}`;
  return <><PageHeader wide title="Teachers" subtitle={`Pay for ${formatBillingMonth(month, new Date())}: who taught, and where each teacher’s pay stands.${validMonth(sp.month ?? "") ? "" : " Last month opens first because it’s the one to approve."}`} actions={<div className="flex flex-wrap gap-2"><Link className="ops-button-secondary" href={`/teachers/pay?view=month&month=${month}`}>Monthly pay</Link>{access.canAssign && <Link className="ops-button-secondary" href={`/teachers/assignments?month=${month}`}>Assign students in bulk</Link>}{access.canManage && <Link className="ops-button-secondary" href={`/teachers?month=${month}&add=1#add-teacher`}>Add teacher</Link>}</div>} />
    <div className="ops-page space-y-5"><PeriodFilter month={month} />
      {month === currentMonth() && access.canStatements && <div className="ops-banner" data-tone="info"><span className="flex-1">{formatBillingMonth(month, new Date())} is still running. These are earnings so far and will change as students join or leave, so they can’t be approved from this list.</span><Link className="ops-link" href={`/teachers?month=${shiftMonth(month, -1)}&pay=approve`}>Go to {formatBillingMonth(shiftMonth(month, -1), new Date())} pay</Link></div>}
      <nav className="ops-status-strip" aria-label="Teacher pay status">
        <Link href={filterHref(null)} aria-current={filter === null ? "true" : undefined}><span>All teachers</span><strong>{rows.length}</strong><small>{formatRM(total)}</small></Link>
        {gaps > 0 && <Link href={filterHref("setup")} aria-current={filter === "setup" ? "true" : undefined} data-tone="warning"><span>Need setup</span><strong>{gaps}</strong></Link>}
        {future ? <Link href={filterHref(null)}><span>Projected · not yet approvable</span><strong>{counts.projected}</strong></Link> : running ? <>
          <Link href={filterHref("running")} aria-current={filter === "running" ? "true" : undefined}><span>Earned so far</span><strong>{counts.running}</strong><small>{formatRM(sums.running)}</small></Link>
          {counts.unpaid + counts.paid > 0 && <Link href={filterHref("unpaid")} aria-current={filter === "unpaid" ? "true" : undefined}><span>Approved early</span><strong>{counts.unpaid + counts.paid}</strong></Link>}</> : <>
          <Link href={filterHref("approve")} aria-current={filter === "approve" ? "true" : undefined} data-tone={counts.approve ? "warning" : undefined}><span>To approve</span><strong>{counts.approve}</strong><small>{formatRM(sums.approve)}</small></Link>
          <Link href={filterHref("unpaid")} aria-current={filter === "unpaid" ? "true" : undefined}><span>Approved, not paid</span><strong>{counts.unpaid}</strong><small>{formatRM(sums.unpaid)}</small></Link>
          <Link href={filterHref("paid")} aria-current={filter === "paid" ? "true" : undefined}><span>Paid</span><strong>{counts.paid}</strong><small>{formatRM(sums.paid)}</small></Link></>}
      </nav>
      {approvable.length > 0 ? <ActionForm action={approveTeacherStatements} submit="Approve ticked statements" className="space-y-3">
        <input type="hidden" name="month" value={month} />
        <section className="ops-card overflow-hidden"><h2 className="ops-card-title">{formatBillingMonth(month, new Date())}<span className="ops-note">{new Set(rows.flatMap(r => r.now.lines.map(l => l.studentId))).size} students taught · counts use subject enrolments</span></h2><div className="ops-scroll"><table className="ops-table ops-table-stack" style={{ minWidth: 700 }}><thead><tr>{approvable.length > 0 && <th className="ops-check-cell"><SelectAllBox name="pick" label="Tick every statement waiting for approval" /></th>}<th>Teacher</th><th>Pay status</th><th className="text-right">Earnings</th><th>Students</th><th>Subjects</th></tr></thead><tbody>{shown.map(row => { const { teacher, now } = row; const state = payState(row); return <tr key={teacher.id}>{approvable.length > 0 && <td className="ops-check-cell">{state === "approve" ? <input type="checkbox" name="pick" value={`${teacher.id}:${now.fingerprint}`} aria-label={`Approve ${teacher.name}`} className="h-4 w-4 accent-brand" /> : null}</td>}<td><Link className="ops-link font-medium" href={`/teachers/${teacher.id}?month=${month}`}>{teacher.name}</Link><span className="block text-xs text-muted">{teacher.teacherCode ? `${teacher.teacherCode} · ` : ""}{now.mode === "SALARY" ? "Monthly salary" : now.mode === "COMMISSION" ? "Subject commission" : "Pay rules not set"}</span></td><td data-label="Pay status"><span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {state === "setup" && <><span className="ops-pill" data-tone="warning">Needs setup</span><Link className="ops-link text-sm" href={`/teachers/${teacher.id}?month=${month}&tab=rules`}>Complete setup</Link></>}
        {state === "approve" && <><span className="ops-pill" data-tone="warning">To approve</span><Link className="ops-link text-sm" href={payHref(teacher.id)}>{access.canStatements ? "Review & approve" : "View statement"}</Link></>}
        {state === "unpaid" && <><span className="ops-pill" data-tone="info">Approved · not paid</span><Link className="ops-link text-sm" href={payHref(teacher.id)}>{access.canStatements ? "Record payout" : "View statement"}</Link></>}
        {state === "paid" && <><span className="ops-pill" data-tone="success">Paid {now.approved?.settlement ? formatDateShort(now.approved.settlement.date) : ""}</span><Link className="ops-link text-sm" href={payHref(teacher.id)}>View</Link></>}
        {state === "running" && <><span className="ops-pill">Month running · so far</span><Link className="ops-link text-sm" href={payHref(teacher.id)}>View so far</Link></>}
        {state === "projected" && <><span className="ops-pill">Projected</span><Link className="ops-link text-sm" href={payHref(teacher.id)}>View</Link></>}
      </span></td><td className="text-right tabular-nums" data-card-aside="">{now.issues.length ? <span className="text-muted">—</span> : formatRM(now.payable)}</td><td data-label="Students">{now.students}</td><td data-label="Subjects"><div className="flex flex-wrap gap-1.5">{teacher.subjectTags.map(tag => <span className="bg-[var(--surface-soft)] px-2 py-1 text-xs font-medium" key={tag.subjectId} title={tag.subject.code}>{tag.subject.name}{sharedNames.has(tag.subjectId) && ` (${tag.subject.code})`}</span>)}{!teacher.subjectTags.length && <span className="ops-note">No subjects tagged</span>}</div></td></tr>; })}{!shown.length && <tr><td colSpan={approvable.length ? 6 : 5} className="ops-empty">{rows.length ? "No teachers in this pay status." : <>No teachers set up for this month.{access.canManage && " Add a teacher below, then assign their subjects and students."}</>}</td></tr>}</tbody></table></div></section>
        <div className="ops-card mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3"><label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" required className="mt-1 h-4 w-4 accent-brand" />I’ve checked the students and earnings of each ticked teacher for {formatBillingMonth(month, new Date())}.</label><span className="ops-note">{approvable.length} waiting · {formatRM(approvable.reduce((sum, r) => sum + r.now.payable, 0))}. Open a teacher to see their full statement first.</span></div>
      </ActionForm> : <section className="ops-card overflow-hidden"><h2 className="ops-card-title">{formatBillingMonth(month, new Date())}<span className="ops-note">{new Set(rows.flatMap(r => r.now.lines.map(l => l.studentId))).size} students taught · counts use subject enrolments</span></h2><div className="ops-scroll"><table className="ops-table ops-table-stack" style={{ minWidth: 700 }}><thead><tr>{approvable.length > 0 && <th className="ops-check-cell"><SelectAllBox name="pick" label="Tick every statement waiting for approval" /></th>}<th>Teacher</th><th>Pay status</th><th className="text-right">Earnings</th><th>Students</th><th>Subjects</th></tr></thead><tbody>{shown.map(row => { const { teacher, now } = row; const state = payState(row); return <tr key={teacher.id}>{approvable.length > 0 && <td className="ops-check-cell">{state === "approve" ? <input type="checkbox" name="pick" value={`${teacher.id}:${now.fingerprint}`} aria-label={`Approve ${teacher.name}`} className="h-4 w-4 accent-brand" /> : null}</td>}<td><Link className="ops-link font-medium" href={`/teachers/${teacher.id}?month=${month}`}>{teacher.name}</Link><span className="block text-xs text-muted">{teacher.teacherCode ? `${teacher.teacherCode} · ` : ""}{now.mode === "SALARY" ? "Monthly salary" : now.mode === "COMMISSION" ? "Subject commission" : "Pay rules not set"}</span></td><td data-label="Pay status"><span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {state === "setup" && <><span className="ops-pill" data-tone="warning">Needs setup</span><Link className="ops-link text-sm" href={`/teachers/${teacher.id}?month=${month}&tab=rules`}>Complete setup</Link></>}
        {state === "approve" && <><span className="ops-pill" data-tone="warning">To approve</span><Link className="ops-link text-sm" href={payHref(teacher.id)}>{access.canStatements ? "Review & approve" : "View statement"}</Link></>}
        {state === "unpaid" && <><span className="ops-pill" data-tone="info">Approved · not paid</span><Link className="ops-link text-sm" href={payHref(teacher.id)}>{access.canStatements ? "Record payout" : "View statement"}</Link></>}
        {state === "paid" && <><span className="ops-pill" data-tone="success">Paid {now.approved?.settlement ? formatDateShort(now.approved.settlement.date) : ""}</span><Link className="ops-link text-sm" href={payHref(teacher.id)}>View</Link></>}
        {state === "running" && <><span className="ops-pill">Month running · so far</span><Link className="ops-link text-sm" href={payHref(teacher.id)}>View so far</Link></>}
        {state === "projected" && <><span className="ops-pill">Projected</span><Link className="ops-link text-sm" href={payHref(teacher.id)}>View</Link></>}
      </span></td><td className="text-right tabular-nums" data-card-aside="">{now.issues.length ? <span className="text-muted">—</span> : formatRM(now.payable)}</td><td data-label="Students">{now.students}</td><td data-label="Subjects"><div className="flex flex-wrap gap-1.5">{teacher.subjectTags.map(tag => <span className="bg-[var(--surface-soft)] px-2 py-1 text-xs font-medium" key={tag.subjectId} title={tag.subject.code}>{tag.subject.name}{sharedNames.has(tag.subjectId) && ` (${tag.subject.code})`}</span>)}{!teacher.subjectTags.length && <span className="ops-note">No subjects tagged</span>}</div></td></tr>; })}{!shown.length && <tr><td colSpan={approvable.length ? 6 : 5} className="ops-empty">{rows.length ? "No teachers in this pay status." : <>No teachers set up for this month.{access.canManage && " Add a teacher below, then assign their subjects and students."}</>}</td></tr>}</tbody></table></div></section>}
      {pendingAccounts.length > 0 && <section className="ops-card p-5 space-y-3"><h2 className="font-semibold text-sm">Finish existing teacher setup</h2><p className="ops-note">These accounts were created before teacher setup was combined. Complete their teaching and pay details here once.</p><div className="flex flex-wrap gap-3">{pendingAccounts.map(a => <Link className="ops-button-secondary" key={a.id} href={`/teachers?month=${month}&account=${a.id}#add-teacher`}>{a.name} · finish setup</Link>)}</div></section>}
      {access.canManage && <details id="add-teacher" className="ops-card p-5" open={!teachers.length || Boolean(existingAccount) || sp.add === "1"}><summary className="cursor-pointer font-medium text-sm">{existingAccount ? `Complete setup · ${existingAccount.name}` : "Add teacher"}</summary><div className="pt-5 max-w-3xl"><TeacherProfileForm key={existingAccount?.id ?? "new"} month={month} existingAccount={existingAccount} canManageLogin={canManageLogin} subjects={subjects} /></div></details>}
      {teachers.some(t => !eligibleMonth(t.startMonth, t.endMonth, month)) && <details className="ops-card p-5"><summary className="text-sm cursor-pointer">Teachers outside the selected month</summary><div className="flex flex-wrap gap-4 pt-4">{teachers.filter(t => !eligibleMonth(t.startMonth, t.endMonth, month)).map(t => <Link key={t.id} className="ops-link text-sm" href={`/teachers/${t.id}?month=${month}&tab=details`}>{t.name}</Link>)}</div></details>}
    </div></>;
}

