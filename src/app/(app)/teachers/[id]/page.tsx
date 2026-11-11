import crypto from "node:crypto";
import Link from "next/link";
import { teacherPayState, monthName } from "@/lib/to-settle";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/auth";
import { teacherViewer } from "@/lib/teacher-access";
import { teacherInclude, teacherMonth, heldByTeacher } from "@/lib/teacher-service";
import { currentDate, currentMonth, roundMoney, shiftMonth, invoiceBalance } from "@/lib/teacher-calculation";
import { validMonth, effectiveRate } from "@/lib/tuition-calculation";
import { formatRM, formatDateShort } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";
import { PeriodFilter } from "@/components/operations/PeriodFilter";
import { ActionForm } from "@/components/operations/ActionForm";
import { CommissionEditor } from "@/components/operations/CommissionEditor";
import { TeacherPayArrangementForm } from "@/components/operations/TeacherPayArrangementForm";
import { TeachingAssignmentHistory } from "@/components/operations/TeachingAssignmentHistory";
import { TeacherProfileForm } from "@/components/operations/TeacherProfileForm";
import { TeacherLoginForm } from "@/components/operations/TeacherLoginForm";
import { TeacherBillingAccessForm } from "@/components/TeacherBillingAccessForm";
import { SettlementForm } from "@/components/operations/SettlementForm";
import { DatePicker } from "@/components/form/DatePicker";
import { approveTeacherStatement, adjustTeacherStatement, recordTeacherHandover } from "@/app/actions/teachers";
import { getOrgSettingsWithoutLogo } from "@/lib/org";
import { safeEarningsReturnLocation } from "@/lib/return-location";
import { teacherProfileView, type TeacherProfileTask, type TeacherProfileSection } from "@/lib/teacher-profile-navigation";
import { PhoneFold } from "@/components/PhoneFold";

export default async function TeacherPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ month?: string; tab?: string; section?: string; plan?: string; returnTo?: string }> }) {
  const { id } = await params, access = await teacherViewer(id), sp = await searchParams;
  const month = validMonth(sp.month ?? "") ? sp.month! : currentMonth();
  const earningsReturn = safeEarningsReturnLocation(sp.returnTo);
  const canManageLogin = access.ownId === null && await hasPermission(access.user, "user.manage");
  const view = teacherProfileView(sp, { own: Boolean(access.ownId), canManage: access.canManage, canAssign: access.canAssign, canManageLogin });
  if (!view) notFound();
  const selectedPlan = sp.plan && /^[A-Za-z0-9_-]{1,128}$/.test(sp.plan) ? sp.plan : "";
  function profileHref(task: TeacherProfileTask, section: TeacherProfileSection, options: { month?: string; plan?: string; anchor?: string } = {}) {
    const query = new URLSearchParams({ month: options.month ?? month, tab: task, section });
    if (task === "teaching" && section === "students" && (options.plan ?? selectedPlan)) query.set("plan", options.plan ?? selectedPlan);
    if (earningsReturn) query.set("returnTo", earningsReturn);
    return `/teachers/${encodeURIComponent(id)}?${query}${options.anchor ? `#${options.anchor}` : ""}`;
  }
  if (view.legacy) redirect(profileHref(view.task, view.section, { anchor: view.anchor }));
  const teaching = view.task === "teaching", pay = view.task === "pay", setup = view.task === "setup";
  const canEditRules = setup && view.section === "rules" && access.canRules;
  const profileSetup = setup && view.section === "profile";
  const tabs = [{ id: "teaching" as const, section: "students" as const, name: "Teaching" }, { id: "pay" as const, section: "earnings" as const, name: "Pay & settlement" }, ...(!access.ownId ? [{ id: "setup" as const, section: access.canManage || canManageLogin ? "profile" as const : access.canAssign ? "assignments" as const : "rules" as const, name: "Setup" }] : [])];
  const teacher = await prisma.teacher.findUnique({ where: { id }, include: teacherInclude }); if (!teacher) notFound();
  const calc = teacherMonth(teacher, month), held = pay ? await heldByTeacher(prisma, id) : 0;
  const canExport = access.ownId !== null || await hasPermission(access.user, "data.export");
  const [plans, billingStudents, collections, movements, org, subjects, account] = await Promise.all([
    canEditRules ? prisma.feePlan.findMany({ where: { active: true, subject: { active: true, teachers: { some: { teacherId: id } } } }, include: { subject: true, rates: true }, orderBy: [{ subject: { name: "asc" } }, { level: "asc" }] }) : Promise.resolve([]),
    profileSetup && canManageLogin && teacher.userId ? prisma.student.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
    pay ? prisma.studentPayment.findMany({ where: { teacherId: id }, include: { student: { select: { name: true } } }, orderBy: { receivedAt: "desc" } }) : Promise.resolve([]),
    pay ? prisma.teacherFundMovement.findMany({ where: { teacherId: id }, orderBy: { date: "desc" } }) : Promise.resolve([]),
    getOrgSettingsWithoutLogo(),
    profileSetup && access.canManage ? prisma.subject.findMany({ where: { OR: [{ active: true }, { teachers: { some: { teacherId: id } } }] }, orderBy: { name: "asc" } }) : Promise.resolve([]),
    profileSetup && canManageLogin && teacher.userId ? prisma.user.findUnique({ where: { id: teacher.userId }, select: { id: true, email: true, active: true, permissions: { include: { permission: true } }, billingStudents: true } }) : Promise.resolve(null),
  ]);
  const monthRange = { gte: `${month}-01`, lt: `${shiftMonth(month, 1)}-01` };
  const [heldCount, coveredCount, coveredByOthersCount] = pay ? await Promise.all([
    prisma.classSession.count({ where: { status: "HELD", date: monthRange, OR: [{ teacherId: id }, { taughtById: id }] } }),
    prisma.classSession.count({ where: { status: "HELD", date: monthRange, taughtById: id, NOT: { teacherId: id } } }),
    prisma.classSession.count({ where: { status: "HELD", date: monthRange, teacherId: id, NOT: { taughtById: id } } }),
  ]) : [0, 0, 0];
  const classStats = { held: heldCount, covered: coveredCount, coveredByOthers: coveredByOthersCount };
  const billingItems = pay && calc.lines.length ? await prisma.invoiceItem.findMany({ where: { enrollmentId: { in: calc.lines.map(l => l.enrollmentId) }, invoice: { billingMonth: month, status: { not: "DRAFT" } } }, include: { invoice: { include: { items: { select: { amount: true } }, allocations: { select: { amount: true } } } } } }) : [];
  const billing = (() => {
    const rows = calc.lines.map(l => {
      const items = billingItems.filter(i => i.enrollmentId === l.enrollmentId);
      if (!items.length) return { enrollmentId: l.enrollmentId, student: l.studentName, subject: `${l.subject} · ${l.level}`, billed: null, collected: null, outstanding: null, commission: l.amount };
      const billed = roundMoney(items.reduce((sum, i) => sum + i.amount, 0));
      const collected = roundMoney(items.reduce((sum, i) => { const b = invoiceBalance(i.invoice); return sum + (b.total ? i.amount * b.paid / b.total : 0); }, 0));
      return { enrollmentId: l.enrollmentId, student: l.studentName, subject: `${l.subject} · ${l.level}`, billed, collected, outstanding: roundMoney(billed - collected), commission: l.amount };
    });
    const total = (k: "billed" | "collected" | "outstanding") => roundMoney(rows.reduce((sum, r) => sum + (r[k] ?? 0), 0));
    return { rows, billed: total("billed"), collected: total("collected"), outstanding: total("outstanding") };
  })();
  const groups = [...new Set(calc.lines.map(l => l.feePlanId))].map(planId => {
    const lines = calc.lines.filter(l => l.feePlanId === planId), first = lines[0];
    return { id: planId, subject: first.subject, level: first.level, count: lines.length, fee: first.normalFee, rule: first.rule === "SALARY" ? "Monthly salary" : first.rate === null ? "Needs setup" : first.rule === "PERCENT" ? `${first.rate}% of normal fee` : `${formatRM(first.rate)} / student`, earnings: lines.some(l => l.amount === null) ? null : roundMoney(lines.reduce((s, l) => s + (l.amount ?? 0), 0)) };
  });
  const selectedLines = selectedPlan ? calc.lines.filter(l => l.feePlanId === selectedPlan) : calc.lines;
  const exportQuery = `kind=teacher&teacherId=${id}&month=${month}`;
  return <><PageHeader wide title={teacher.name} subtitle={setup ? "Profile, sign-in, subjects and pay rules" : teaching ? `${monthName(month)} · students and subjects` : `${monthName(month)} · ${calc.approved?.settlement ? "paid" : calc.approved ? "approved, not paid yet" : "not approved yet"}`} actions={<div className="flex flex-wrap gap-2">{earningsReturn ? <Link className="ops-button-secondary" href={`${earningsReturn}#earnings-${encodeURIComponent(id)}`}>Back to earnings</Link> : !access.ownId && <Link className="ops-button-secondary" href="/teachers">All teachers</Link>}<Link className="ops-button-secondary" href={`/teachers/pay?view=month&month=${month}`}>Monthly pay</Link></div>} />
    <div className="ops-page space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><PeriodFilter month={month} fields={{ tab: view.task, section: view.section, ...(teaching && view.section === "students" && selectedPlan ? { plan: selectedPlan } : {}), ...(earningsReturn ? { returnTo: earningsReturn } : {}) }} />{canExport && <details className="relative bh-no-print"><summary className="ops-button-secondary cursor-pointer list-none">Export</summary><div className="absolute right-0 z-40 mt-2 flex min-w-40 flex-col gap-1 rounded-lg border border-border bg-surface p-2"><a className="ops-tab" href={`/api/reports/export?${exportQuery}&format=xlsx`}>Excel</a><a className="ops-tab" href={`/api/reports/export?${exportQuery}&format=csv`}>CSV</a><a className="ops-tab" href={`/api/reports/export?${exportQuery}&format=pdf`}>PDF</a><Link className="ops-tab" href={`/reports/print?${exportQuery}`} target="_blank">Print</Link></div></details>}</div>
      <nav className="ops-tabs bh-no-print" aria-label="Teacher tasks">{tabs.map(t => <Link key={t.id} className="ops-tab" aria-current={view.task === t.id ? "page" : undefined} href={profileHref(t.id, t.section)}>{t.name}</Link>)}</nav>
      {teaching && <><nav className="ops-tabs" aria-label="Teaching view"><Link className="ops-tab" aria-current={view.section === "students" ? "page" : undefined} href={profileHref("teaching", "students")}>Students & subjects</Link><Link className="ops-tab" aria-current={view.section === "trend" ? "page" : undefined} href={profileHref("teaching", "trend")}>Yearly trend</Link><Link className="ops-tab" href={`/teachers/movement?${new URLSearchParams(access.ownId ? { month } : { teacherId: id, month })}`}>Headcount movement</Link><Link className="ops-tab" href={`/attendance?${new URLSearchParams(access.ownId ? { month } : { teacherId: id, month })}`}>Attendance</Link></nav><p className="text-sm text-muted">{calc.students} students · {new Set(calc.lines.map(l => l.feePlanId)).size} subject and form groups · {monthName(month)}{calc.approved ? " (as approved)" : ""}</p></>}
      {setup && <><p className="ops-note">Changes to pay rules apply from a chosen month, so approved months stay as they were.</p><nav className="ops-tabs" aria-label="Setup category">{(access.canManage || canManageLogin) && <Link className="ops-tab" aria-current={view.section === "profile" ? "page" : undefined} href={profileHref("setup", "profile")}>Profile & access</Link>}<Link className="ops-tab" aria-current={view.section === "rules" ? "page" : undefined} href={profileHref("setup", "rules")}>Subjects & pay</Link>{access.canAssign && <Link className="ops-tab" aria-current={view.section === "assignments" ? "page" : undefined} href={profileHref("setup", "assignments")}>Teaching assignments</Link>}</nav></>}
      {!setup && calc.issues.length > 0 && <div className="ops-card p-4 text-sm space-y-1"><p className="font-medium">Complete setup before approving earnings</p>{calc.issues.map(issue => <p key={issue} className="text-muted">{issue}</p>)}{access.canRules && <Link className="ops-link inline-block pt-2" href={profileHref("setup", "rules")}>Review pay rules</Link>}</div>}
      {teaching && view.section === "students" && <>
        <section className="ops-card overflow-hidden"><h2 className="ops-card-title">Subject breakdown<span className="ops-note">One student may take several subjects</span></h2><div className="ops-scroll"><table className="ops-table min-w-[600px] ops-table-stack"><thead><tr><th>Subject</th><th>Form</th><th>Enrolments</th><th>Normal fee</th><th>Teacher rule</th><th>Earnings</th></tr></thead><tbody>{groups.map(g => <tr key={g.id}><td>{g.subject}</td><td>{g.level}</td><td><Link className="ops-link" href={profileHref("teaching", "students", { plan: g.id, anchor: "teacher-students" })}>{g.count}</Link></td><td>{g.fee === null ? "Not set" : formatRM(g.fee)}</td><td>{g.rule}</td><td data-card-aside={g.earnings !== null && calc.mode !== "SALARY" ? "" : undefined}>{g.earnings === null ? "Needs setup" : calc.mode === "SALARY" ? "Included in salary" : formatRM(g.earnings)}</td></tr>)}{!groups.length && <tr><td colSpan={6} className="ops-empty">No teaching assignments in this month.{access.canAssign && <Link className="ops-link ml-2" href={`/teachers/assignments?month=${month}`}>Assign subject enrolments</Link>}</td></tr>}</tbody></table></div></section>
        <section id="teacher-students" className="ops-card overflow-hidden"><h2 className="ops-card-title">{selectedPlan ? groups.find(g => g.id === selectedPlan)?.subject ?? "Selected subject" : "All students"} · {selectedLines.length} subject enrolments{selectedPlan && <Link className="ops-link text-xs font-normal" href={profileHref("teaching", "students", { plan: "" })}>Show all subjects</Link>}</h2><div className="ops-scroll"><table className="ops-table ops-table-stack ops-table-rows"><thead><tr><th>Student</th><th>Subject / form</th><th>Normal fee</th><th>Teacher earnings</th></tr></thead><tbody>{selectedLines.map(l => <tr key={l.enrollmentId}><td><Link className="ops-link" href={access.ownId ? `/students/${encodeURIComponent(l.studentId)}/remarks` : `/students/${encodeURIComponent(l.studentId)}`} title={access.ownId ? "Remarks about this student" : undefined}>{l.studentName}</Link></td><td>{l.subject} · {l.level}</td><td>{l.normalFee === null ? "Not set" : formatRM(l.normalFee)}</td><td data-card-aside={l.amount !== null && calc.mode !== "SALARY" ? "" : undefined}>{l.amount === null ? "Needs setup" : calc.mode === "SALARY" ? "Included in salary" : formatRM(l.amount)}</td></tr>)}{!selectedLines.length && <tr><td colSpan={4} className="ops-empty">No students in this scope.</td></tr>}</tbody></table></div></section>
      </>}
      {teaching && view.section === "trend" && <section className="ops-card overflow-hidden"><h2 className="ops-card-title">{month.slice(0, 4)} teaching trend<span className="ops-note">Select a month to view its students</span></h2><div className="ops-scroll"><table className="ops-table min-w-[900px]"><thead><tr><th>Subject / form</th>{Array.from({ length: 12 }, (_, i) => <th key={i}>{new Date(2026, i).toLocaleString("en", { month: "short" }).replace("Sept", "Sep")}</th>)}</tr></thead><tbody>{(() => {
        const months = Array.from({ length: 12 }, (_, i) => `${month.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`), values = months.map(m => m > currentMonth() || m < teacher.startMonth ? null : teacherMonth(teacher, m));
        const keys = [...new Set(values.flatMap(v => v?.lines.map(l => l.feePlanId) ?? []))];
        return <>{keys.map(key => { const first = values.flatMap(v => v?.lines ?? []).find(l => l.feePlanId === key)!; return <tr key={key}><td className="font-medium whitespace-nowrap">{first.subject} · {first.level}</td>{values.map((v, i) => <td key={i}>{v ? <Link className="ops-link" href={profileHref("teaching", "students", { month: months[i], plan: key, anchor: "teacher-students" })}>{v.lines.filter(l => l.feePlanId === key).length}</Link> : "N/A"}</td>)}</tr>; })}<tr className="font-semibold"><td>Unique students</td>{values.map((v, i) => <td key={i}>{v ? <Link className="ops-link" href={profileHref("teaching", "students", { month: months[i], plan: "" })}>{v.students}</Link> : "N/A"}</td>)}</tr></>;
      })()}</tbody></table></div><p className="ops-note p-4">The current month is a live enrolment count. Changes in student numbers describe workload and demand; they do not measure teaching quality.</p></section>}
      {setup && view.section === "rules" && <div className="space-y-5"><section className="ops-card p-5"><h2 className="font-semibold mb-4">Pay arrangement</h2><div className="space-y-2 mb-5 text-sm">{teacher.payArrangements.sort((a, b) => b.effectiveMonth.localeCompare(a.effectiveMonth)).map(p => <p key={p.id}>{p.effectiveMonth} onward · {p.mode === "SALARY" ? `${formatRM(p.salary)} monthly salary` : "Subject commission"}</p>)}</div>{canEditRules && <details><summary className="ops-link cursor-pointer text-sm">Add a future pay arrangement</summary><div className="pt-4"><TeacherPayArrangementForm teacherId={id} month={month} /></div></details>}</section>
        {canEditRules && <section className="ops-card p-5"><h2 className="font-semibold mb-4">Commission by subject and form</h2><p className="ops-note mb-4">Only tagged teaching subjects appear here. {access.canManage && <Link className="ops-link" href={profileHref("setup", "profile")}>Edit teaching subjects</Link>}</p><CommissionEditor key={`${id}:${month}`} teacherId={id} month={month} plans={plans.map(p => ({ id: p.id, subject: p.subject.name, level: p.level, fee: effectiveRate(p.rates, month)?.amount ?? null }))} rules={teacher.subjectRates} /></section>}
        <details className="ops-card p-5"><summary className="text-sm cursor-pointer">Commission history · {teacher.subjectRates.length} rules</summary><div className="ops-scroll pt-3"><table className="ops-table ops-table-stack"><thead><tr><th>Subject / form</th><th>Effective month</th><th>Rule</th></tr></thead><tbody>{teacher.subjectRates.sort((a, b) => b.effectiveMonth.localeCompare(a.effectiveMonth)).map(r => <tr key={r.id}><td>{r.feePlan.label}</td><td>{r.effectiveMonth}</td><td>{r.mode === "PERCENT" ? `${r.value}%` : `${formatRM(r.value)} per student`}</td></tr>)}</tbody></table></div></details>
      </div>}
      {pay && (() => {
        const state = teacherPayState(calc, month, currentMonth());
        const label = { setup: "Pay rules incomplete", approve: "To approve", unpaid: "Approved · not paid", paid: `Paid ${calc.approved?.settlement ? formatDateShort(calc.approved.settlement.date) : ""}`, running: "Month still running", projected: "Month not started" }[state];
        const tone = { setup: "danger", approve: "warning", unpaid: "info", paid: "success", running: undefined, projected: undefined }[state];
        const done = (step: number) => state === "paid" ? true : state === "unpaid" ? step < 3 : false;
        const current = state === "unpaid" ? 3 : state === "paid" ? 0 : 1;
        const approveForm = <ActionForm action={approveTeacherStatement} submit={`Approve ${formatRM(calc.payable)}`}><input type="hidden" name="teacherId" value={id} /><input type="hidden" name="month" value={month} /><input type="hidden" name="fingerprint" value={calc.fingerprint} /><label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" required className="mt-1 h-4 w-4 accent-brand" />I’ve checked {teacher.name}’s students, fees and pay rules for {monthName(month)} (listed below).</label></ActionForm>;
        return <section id="teacher-statement" className="ops-card overflow-hidden">
          <div className="pay-head"><div><h2>{monthName(month)} pay</h2><p>{teacher.name} · {org.name}</p></div><span className="ops-pill" data-tone={tone}>{label}</span></div>
          <ol className="pay-steps" aria-label="Pay steps">
            {[["Check students and earnings", 1], ["Approve", 2], ["Record payout", 3]].map(([text, step]) => <li key={step} data-done={done(step as number)} data-current={current === step || (current === 1 && step === 2)}><span>{done(step as number) ? "✓" : step}</span>{text}</li>)}
          </ol>
          <div className="ops-statement-grid p-5"><div className="space-y-3 text-sm">
            <p className="pay-total">{calc.issues.length ? "—" : formatRM(calc.payable)}<small>{calc.approved ? "approved earnings" : state === "running" ? "earned so far" : `earned in ${monthName(month)}`}</small></p>
            <div className="flex justify-between"><span>{calc.mode === "SALARY" ? "Monthly salary" : "Commission on subject fees"}</span><strong>{calc.issues.length ? "Needs setup" : formatRM(calc.gross)}</strong></div>
            <div className="flex justify-between"><span>Corrections</span><span>{formatRM(calc.adjustment)}</span></div>
            {calc.approved?.adjustments.map(a => <p key={a.id} className="text-xs text-muted">{formatRM(a.amount)} · {a.reason} · {formatDateShort(a.createdAt)}</p>)}
          </div>
          <aside className="ops-statement-side"><p className="text-xs font-semibold text-muted">Teaching in {monthName(month)}</p><dl className="ops-facts">
            <div><dt>Students taught</dt><dd>{calc.students} ({calc.enrolments} subject enrolments)</dd></div>
            <div><dt>Classes recorded</dt><dd>{classStats.held}</dd></div>
            <div><dt>Replacement classes taught</dt><dd>{classStats.covered}</dd></div>
            <div><dt>Own classes covered by others</dt><dd>{classStats.coveredByOthers}</dd></div>
          </dl><p className="ops-note mt-3">Replacement classes don’t change pay automatically. <Link className="ops-link" href={`/attendance?${new URLSearchParams(access.ownId ? { month } : { teacherId: id, month })}`}>Open attendance</Link></p></aside></div>
          <p className="ops-note px-5 pb-4">Pay is worked out from normal subject fees, so it doesn’t change when a parent pays late. Money this teacher collected from parents is handled in the payout, below.</p>
          <div className="pay-action">
            {state === "setup" && <div className="space-y-2"><p className="text-sm font-medium text-danger">This teacher’s pay can’t be worked out yet.</p><p className="text-sm">{calc.issues.join(" ")}</p>{!access.ownId && <Link className="ops-button-primary" href={profileHref("setup", "rules")}>Set pay rules</Link>}</div>}
            {state === "projected" && <p className="text-sm text-muted">{monthName(month)} hasn’t started yet. Pay can be approved once the month is under way.</p>}
            {state === "running" && <div className="space-y-3"><p className="text-sm">{monthName(month)} is still running, so this is pay earned so far. It’s approved after the month ends, once students who join or leave are counted.</p>
              {access.canStatements && calc.mode !== "INACTIVE" && <details><summary className="ops-link cursor-pointer text-sm">Approve early anyway</summary><div className="pt-3">{approveForm}</div></details>}</div>}
            {state === "approve" && (access.canStatements && calc.mode !== "INACTIVE" ? <div className="space-y-3">
              {classStats.held === 0 && <p className="ops-banner" data-tone="warning">No classes are recorded for {teacher.name} in {monthName(month)}. If they taught, check attendance before approving.</p>}
              {approveForm}</div>
              : <p className="text-sm text-muted">Waiting for approval by finance staff.</p>)}
            {state === "unpaid" && (access.canStatements ? <div className="space-y-4"><div><h3 className="font-semibold">Record the payout</h3><p className="ops-note mt-1">Use this after you’ve paid the teacher. It records the payment; it doesn’t send money.</p></div>
              <div className="max-w-xl"><SettlementForm key={crypto.randomUUID()} statementId={calc.approved!.id} payable={calc.payable} held={held} date={currentDate()} requestKey={crypto.randomUUID()} /></div>
              <details className="border-t border-border pt-4"><summary className="ops-link cursor-pointer text-sm">Add a correction before paying</summary><div className="max-w-xl pt-4"><ActionForm action={adjustTeacherStatement} submit="Save correction"><input type="hidden" name="statementId" value={calc.approved!.id} /><input type="hidden" name="requestKey" value={crypto.randomUUID()} /><label className="ops-label">Amount (RM; use a minus sign to reduce)<input name="amount" className="ops-field" type="number" step="0.01" required /></label><label className="ops-label">Reason<input name="reason" className="ops-field" minLength={5} maxLength={1000} required placeholder="e.g. 2 replacement classes for Ms Lee on 12 Oct" /></label></ActionForm></div></details></div>
              : <p className="text-sm text-muted">Approved {calc.approved ? formatDateShort(calc.approved.approvedAt) : ""}. Waiting for the payout to be recorded.</p>)}
            {state === "paid" && calc.approved?.settlement && <div className="pay-paid"><p className="font-semibold">Paid on {formatDateShort(calc.approved.settlement.date)}</p>
              <dl><div><dt>Paid to teacher</dt><dd>{formatRM(calc.approved.settlement.paidAmount)}</dd></div><div><dt>Kept from money they collected</dt><dd>{formatRM(calc.approved.settlement.offsetAmount)}</dd></div>{calc.approved.settlement.reference && <div><dt>Reference</dt><dd>{calc.approved.settlement.reference}</dd></div>}</dl></div>}
          </div>
        </section>;
      })()}
      {pay && <section id="teacher-billing" className="ops-card overflow-hidden"><h2 className="ops-card-title">Students and fees · {monthName(month)}<span className="ops-note">What each student was billed and has paid this month</span></h2>
        <PhoneFold label={`Show all ${billing.rows.length} students`}><div className="ops-scroll"><table className="ops-table ops-table-numeric ops-text-2 ops-table-stack"><thead><tr><th>Student</th><th>Subject · form</th><th>Billed</th><th>Paid</th><th>Unpaid</th><th>Commission</th></tr></thead><tbody>
          {billing.rows.map(r => <tr key={r.enrollmentId}><td>{r.student}</td><td>{r.subject}</td><td>{r.billed === null ? <span className="text-muted">Not invoiced</span> : formatRM(r.billed)}</td><td>{r.collected === null ? "—" : formatRM(r.collected)}</td>
            <td className={r.outstanding ? "text-[var(--calendar-red)] font-semibold" : ""}>{r.outstanding === null ? "—" : formatRM(r.outstanding)}</td><td data-card-aside={r.commission !== null && calc.mode !== "SALARY" ? "" : undefined}>{r.commission === null ? "Needs setup" : calc.mode === "SALARY" ? "In salary" : formatRM(r.commission)}</td></tr>)}
          {!billing.rows.length && <tr><td colSpan={6} className="ops-empty">No students in this month.</td></tr>}
        </tbody>{billing.rows.length > 0 && <tfoot><tr><th>Total · {billing.rows.length} subject enrolments</th><th></th><th>{formatRM(billing.billed)}</th><th>{formatRM(billing.collected)}</th><th>{formatRM(billing.outstanding)}</th><th>{calc.mode === "SALARY" ? "In salary" : formatRM(calc.gross)}</th></tr></tfoot>}</table></div></PhoneFold>
        <p className="ops-note px-5 py-3 border-t border-border">Commission uses normal fees, whether or not parents have paid. Use the unpaid column to follow up with families.</p></section>}
      {pay && <div id="teacher-collections" className="space-y-5"><div><h2 className="text-lg font-semibold">Money collected from parents</h2><p className="mt-2 text-sm">Still held by this teacher today: <strong>{formatRM(held)}</strong></p><p className="ops-note mt-1">Fees parents paid to the teacher instead of the centre. It isn’t part of {monthName(month)} earnings; it’s handed over or kept from the payout.</p></div>
        {access.canCollections && held <= 0 && <p className="ops-note">Nothing to hand over: this teacher holds no parent money today.</p>}
        {access.canCollections && held > 0 && <details className="ops-card p-5"><summary className="ops-link text-sm cursor-pointer">Record money the teacher handed to the centre</summary><div className="max-w-xl pt-4"><ActionForm key={crypto.randomUUID()} action={recordTeacherHandover} submit="Record verified handover"><input type="hidden" name="teacherId" value={id} /><input type="hidden" name="requestKey" value={crypto.randomUUID()} /><div className="ops-form-grid"><label className="ops-label">Amount handed over (RM)<input className="ops-field" name="amount" type="number" min="0.01" max={held} step="0.01" required /></label><label className="ops-label">Date<DatePicker label="Handover date" name="date" defaultValue={currentDate()} required /></label></div><label className="ops-label">Receipt / transfer reference<input className="ops-field" name="reference" required maxLength={250} /></label></ActionForm></div></details>}
        <section className="ops-card overflow-hidden"><h2 className="ops-card-title">Payments from parents</h2><div className="ops-scroll"><table className="ops-table ops-table-stack ops-table-rows"><thead><tr><th>Date</th><th>Student</th><th>Method</th><th>Amount</th><th>Destination</th><th>Reference</th></tr></thead><tbody>{collections.map(p => <tr key={p.id}><td className="whitespace-nowrap">{formatDateShort(p.receivedAt)}</td><td data-card-title="">{p.student.name}</td><td>{p.method}</td><td data-card-aside="">{formatRM(p.amount)}</td><td>{p.holder === "TEACHER" ? "Held by teacher" : "Paid directly to centre"}</td><td>{p.reference}</td></tr>)}{!collections.length && <tr><td colSpan={6} className="ops-empty">No payments from parents recorded for this teacher. Staff take payments at the Counter.</td></tr>}</tbody></table></div></section>
        <section className="ops-card overflow-hidden"><h2 className="ops-card-title">Handed over or kept from pay</h2><div className="ops-scroll"><table className="ops-table ops-table-stack"><thead><tr><th>Date</th><th>Movement</th><th>Amount</th><th>Reference</th></tr></thead><tbody>{movements.map(m => <tr key={m.id}><td>{formatDateShort(m.date)}</td><td>{m.kind === "OFFSET" ? "Kept from pay" : m.kind === "OPENING" ? "Held at go-live (brought forward)" : "Handed to centre"}</td><td>{formatRM(m.amount)}</td><td>{m.reference}</td></tr>)}{!movements.length && <tr><td colSpan={4} className="ops-empty">No handovers or offsets recorded.</td></tr>}</tbody></table></div></section>
      </div>}
      {setup && <>{profileSetup && access.canManage && <section className="ops-card p-5"><h2 className="font-semibold mb-4">Teacher details</h2><TeacherProfileForm key={teacher.id} month={month} teacher={{ id: teacher.id, name: teacher.name, startMonth: teacher.startMonth, endMonth: teacher.endMonth, notes: teacher.notes }} subjects={subjects} selectedSubjects={teacher.subjectTags.map(tag => tag.subjectId)} /></section>}{view.section === "assignments" && access.canAssign && <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Teaching assignments</h2><Link className="ops-button-secondary" href={`/teachers/assignments?month=${month}`}>Assign subject enrolments</Link></div><p className="ops-note">End months preserve teaching history. Add or transfer enrolments through the existing assignment flow.</p><TeachingAssignmentHistory key={`${id}:${month}`} rows={teacher.assignments.map(a => ({ id: a.id, student: a.enrollment.student.name, subject: a.enrollment.feePlan.subject.name, level: a.enrollment.feePlan.level, startMonth: a.startMonth, endMonth: a.endMonth }))} /></section>}</>}
      {profileSetup && canManageLogin && <section id="teacher-access" className="ops-card p-5 space-y-5"><h2 className="font-semibold">Sign-in & billing</h2><TeacherLoginForm key={`${teacher.id}:${account?.id ?? "none"}`} teacherId={teacher.id} account={account} />{account && <TeacherBillingAccessForm key={account.id} userId={account.id} keys={account.permissions.map(p => p.permission.key)} assignedIds={account.billingStudents.map(a => a.studentId)} students={billingStudents} />}</section>}
      {pay && <details id="teacher-pay-basis" className="ops-card p-5" open={view.section === "basis"}><summary className="cursor-pointer font-medium text-sm">How pay is worked out (rules and history)</summary><div className="space-y-3 pt-4 text-sm"><p className="ops-note">Salary or commission is worked out from the rules below and normal subject fees. Attendance and parent payments don’t change the formula.</p>{teacher.payArrangements.map(p => <p key={p.id}>{p.effectiveMonth} onward · {p.mode === "SALARY" ? `${formatRM(p.salary)} monthly salary` : "Subject commission"}</p>)}{teacher.subjectRates.map(r => <p key={r.id}>{r.feePlan.label} · {r.effectiveMonth} · {r.mode === "PERCENT" ? `${r.value}%` : `${formatRM(r.value)} per student`}</p>)}</div></details>}
    </div></>;
}
