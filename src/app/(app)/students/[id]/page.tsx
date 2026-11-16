import { requireStudentBillingAccess } from "@/lib/billing-access";
import { hasPermission } from "@/lib/auth";
import { FEATURES } from "@/config/features";
import { EnrollmentPanel } from "@/components/EnrollmentPanel";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { updateStudentInPlace, changeStudentStatus, addStudentContact, removeStudentContact } from "@/app/actions/students";
import { StudentContactEditor, StudentProfileFacts } from "../StudentForm";
import { formatMonthShort, formatRM, formatDateShort, formatBillingMonth, statusLabel as invoiceStatusLabel, readableDates, summaryParts } from "@/lib/format";
import { StudentAccountPanel } from "@/components/StudentAccountPanel";
import { invoiceBalance, currentDate, currentMonth, shiftMonth, roundMoney } from "@/lib/teacher-calculation";
import { studentAccount } from "@/lib/student-accounts";
import { resolveMonthly } from "@/lib/tuition-billing";
import { validMonth, eligibleMonth } from "@/lib/tuition-calculation";
import { StudentAccountAnchor } from "../StudentDetailTabs";
import { ChangeStatusButton, StatusPill } from "@/components/students/StudentLifecycle";
import { RemarksThread } from "@/components/students/RemarksThread";
import { isNewRemark, lastRemarkRead, NEW_WINDOW_DAYS } from "@/lib/remarks";
import { transitionLabel, statusLabel } from "@/lib/student-lifecycle";
import { auditChanges, daysAgo } from "@/lib/audit";
import { attendanceSummary, ATTENDANCE_LABELS } from "@/lib/attendance";

const TABS = ["subjects", "account", "family", "attendance", "remarks", "history"] as const;
type Tab = typeof TABS[number];

export default async function StudentPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; activity?: string; month?: string }>;
}) {
  const { id } = await params;
  const user = await requireStudentBillingAccess(id);
  const staff = user.role !== "TEACHER";
  const [canEdit, canLifecycle, canAudit, monthlyPermission, manualPermission] = await Promise.all([
    hasPermission(user, "student.edit"), hasPermission(user, "student.lifecycle"), hasPermission(user, "audit.view"),
    FEATURES.tuitionBilling ? hasPermission(user, "invoice.monthly.create") : false, hasPermission(user, "invoice.create"),
  ]);
  const student = await prisma.student.findUnique({ where: { id }, include: {
    invoices: { orderBy: { createdAt: "desc" }, include: { items: true, allocations: true } },
    enrollments: { select: { startMonth: true, endMonth: true, feePlan: { select: { subject: { select: { name: true } } } } } },
  } });
  if (!student) notFound();
  const sp = await searchParams;
  const showHistory = staff && (canAudit || canEdit);
  const financeAccount = FEATURES.studentAccounts && staff;
  const canManageAccount = financeAccount && await hasPermission(user, "account.manage");
  // Finance staff open a record to deal with money; everyone else starts on subjects.
  const requested = (TABS as readonly string[]).includes(sp.tab ?? "") ? sp.tab as Tab : canManageAccount || !FEATURES.tuitionBilling ? "account" : "subjects";
  const tab: Tab = requested === "history" && !showHistory ? "subjects" : requested === "subjects" && !FEATURES.tuitionBilling ? "account" : requested;
  const canMonthly = student.active && monthlyPermission;
  const canManual = student.active && manualPermission;
  const activity = sp.activity === "payments" ? "payments" : "invoices";
  const month = currentMonth();
  const currentSubjects = student.enrollments.filter(e => eligibleMonth(e.startMonth, e.endMonth, month) || e.startMonth > month).length;
  const viewLink = (nextTab: Tab, nextActivity?: string) => {
    const query = new URLSearchParams({ tab: nextTab });
    if (nextActivity) query.set("activity", nextActivity);
    if (validMonth(sp.month ?? "")) query.set("month", sp.month!);
    return `/students/${encodeURIComponent(id)}?${query}`;
  };

  // Money history needs finance or audit access; profile history is visible to student editors.
  const financeHistory = canAudit || canManageAccount;
  const hiddenEntities = financeHistory ? [] : ["Payment", "Invoice"];
  const [recentChange, remarkCount, account, monthPreview, attendance, remarkReadAt] = await Promise.all([
    staff ? prisma.auditLog.findFirst({ where: { studentId: id, createdAt: { gte: daysAgo(7) }, action: { not: "CREATE" }, entity: { notIn: hiddenEntities } }, orderBy: { createdAt: "desc" } }) : null,
    prisma.studentRemark.count({ where: { studentId: id, ...(staff ? {} : { audience: "TEAM" }) } }),
    financeAccount ? studentAccount(id) : null,
    FEATURES.tuitionBilling && student.active && (student.enrollments.some(e => eligibleMonth(e.startMonth, e.endMonth, month)) || student.invoices.some(i => i.billingMonth === month)) ? resolveMonthly(id, month).catch((error: unknown) => ({ error: error instanceof Error ? error.message : "Fees could not be calculated." })) : null,
    prisma.attendanceRecord.findMany({ where: { studentId: id, session: { status: "HELD" } }, select: { status: true, session: { select: { date: true } } }, take: 400 }),
    lastRemarkRead(user.id, id),
  ]);
  const newRemarks = (await prisma.studentRemark.findMany({ where: { studentId: id, createdAt: { gte: daysAgo(NEW_WINDOW_DAYS) }, ...(staff ? {} : { audience: "TEAM" }) }, select: { authorId: true, createdAt: true } }))
    .filter(r => isNewRemark(r, user.id, remarkReadAt)).length;
  const thisMonthSubjects = student.enrollments.filter(e => eligibleMonth(e.startMonth, e.endMonth, month)).map(e => e.feePlan.subject.name);
  const attendanceStats = attendanceSummary(attendance.map(r => ({ status: r.status, date: r.session.date })));
  const monthInvoice = monthPreview && "existingId" in monthPreview && monthPreview.existingId ? student.invoices.find(i => i.id === monthPreview.existingId) : undefined;

  const invoiceHistory = <section className="min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
      <h3 className="text-sm font-semibold">Invoices & receipts · {student.invoices.length}</h3>
      {(canMonthly || canManual) && <span className="flex flex-wrap gap-x-4 gap-y-1">{canMonthly && <Link className="ops-link text-sm" href={`/invoices/monthly?student=${id}`}>+ Monthly invoice</Link>}{canManual && <Link className="ops-link text-sm" href={`/invoices/new?student=${encodeURIComponent(id)}`}>+ One-off invoice</Link>}</span>}
    </div>
    {!student.invoices.length ? <p className="ops-empty text-sm">No invoices yet for this student.</p> : <ul className="divide-y divide-border">
      {student.invoices.map(inv => {
        const balance = invoiceBalance(inv);
        return <li key={inv.id}><Link href={`/invoices/${inv.id}`} className="flex items-start justify-between gap-4 py-3 hover:bg-surface-soft">
          <div className="min-w-0"><p className="text-sm font-medium">#{inv.number} · {inv.status === "PAID" ? "Receipt" : "Invoice"}{inv.billingMonth ? ` · ${formatMonthShort(inv.billingMonth)}` : ""}</p>
            <p className="mt-1 text-xs text-muted">{formatDateShort(inv.issueDate)}</p>
            {inv.notes && <p className="mt-1 break-words text-xs text-muted">{inv.notes}</p>}</div>
          <div className="shrink-0 text-right text-sm"><p className={`tabular-nums ${inv.status === "SENT" && balance.due > 0 ? "font-semibold text-[var(--calendar-red)]" : ""}`}>{formatRM(balance.total)}</p>
            <p className={`mt-1 text-xs ${inv.status === "SENT" && balance.due > 0 ? "text-[var(--calendar-red)]" : "text-muted"}`}>{invoiceStatusLabel(inv.status)}</p>
            {inv.status !== "DRAFT" && inv.status !== "PAID" && balance.paid > 0 && <p className="mt-1 text-xs text-muted">{formatRM(balance.due)} remaining</p>}</div>
        </Link></li>;
      })}
    </ul>}
  </section>;

  const tabs: [Tab, string][] = [
    ...(FEATURES.tuitionBilling ? [["subjects", "Subjects"] as [Tab, string]] : []),
    ["account", financeAccount ? "Account" : "Invoices & receipts"],
    ...(staff ? [["family", "Family"] as [Tab, string]] : []),
    ["attendance", "Attendance"],
    ["remarks", newRemarks ? `Remarks · ${newRemarks} new` : `Remarks${remarkCount ? ` · ${remarkCount}` : ""}`],
    ...(showHistory ? [["history", "History"] as [Tab, string]] : []),
  ];
  const profile = {
    id: student.id, studentCode: student.studentCode, name: student.name, chineseName: student.chineseName, birthYear: student.birthYear,
    dateOfBirth: student.dateOfBirth, gender: student.gender, school: student.school, schoolLevel: student.schoolLevel, address: student.address,
    parentName: student.parentName, parentPhone: student.parentPhone, parentEmail: student.parentEmail, parentTelegram: student.parentTelegram,
    registeredOn: student.registeredOn, marketingStatus: student.marketingStatus, notes: student.notes, status: student.status,
  };

  return <>
    <StudentAccountAnchor studentId={id} tab={tab} />
    <PageHeader wide title={student.name}
      subtitle={[student.studentCode, student.chineseName, student.birthYear ? `Born ${student.birthYear}` : null, student.schoolLevel].filter(Boolean).join(" · ") || "Student record"}
      actions={<div className="flex flex-wrap items-center gap-2"><StatusPill status={student.status} />
        {canLifecycle && staff && <ChangeStatusButton studentId={id} status={student.status} today={currentDate()} nextMonth={shiftMonth(month, 1)} currentSubjects={currentSubjects} attended={attendanceStats.attended > 0} action={changeStudentStatus} />}</div>} />
    <div className="ops-page space-y-5">
      {recentChange && <div className="ops-banner" data-tone="info">
        <span className="ops-pill" data-tone="info">Updated</span>
        <strong className="min-w-0 font-semibold" style={{ flex: "1 1 14rem" }}>{readableDates(bannerHeadline(recentChange.summary))}</strong>
        <span className="basis-full ops-note">{recentChange.actorName} · {recentChange.createdAt.toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short" }).replace("Sept", "Sep")}</span>
        {recentChange.reason && <span className="basis-full text-sm">Reason: “{recentChange.reason}”</span>}
        {showHistory && <Link className="ops-link text-sm" href={viewLink("history")}>View full change</Link>}
      </div>}
      <section className="stu-glance" aria-label="At a glance">
        {account && <div className="stu-glance-card">
          <p className="stu-glance-label">Balance</p>
          <p className={`stu-glance-value ${account.outstanding > account.credit ? "text-danger" : ""}`}>{account.outstanding > account.credit ? `Owes ${formatRM(roundMoney(account.outstanding - account.credit))}` : account.credit > account.outstanding ? `${formatRM(roundMoney(account.credit - account.outstanding))} credit` : "Nothing owed"}</p>
          <p className="stu-glance-sub">{account.invoices.filter(i => i.status !== "DRAFT" && i.due > 0).length} unpaid invoice{account.invoices.filter(i => i.status !== "DRAFT" && i.due > 0).length === 1 ? "" : "s"}{account.payments[account.payments.length - 1] ? ` · last paid ${formatDateShort(account.payments[account.payments.length - 1].receivedAt)}` : ""}</p>
          <div className="stu-glance-actions">{canManageAccount && <Link className="ops-button-primary" href={`/counter?family=${encodeURIComponent(student.phoneKey || id)}`}>Take payment</Link>}{tab !== "account" && <Link className="ops-link text-sm" href={viewLink("account")}>View account</Link>}</div>
        </div>}
        {monthPreview && <div className="stu-glance-card">
          <p className="stu-glance-label">{formatBillingMonth(month, new Date())} fees</p>
          {"error" in monthPreview && monthPreview.error ? <><p className="stu-glance-value text-warning">Needs fixing</p><p className="stu-glance-sub">{monthPreview.error}</p>
            <div className="stu-glance-actions"><Link className="ops-link text-sm" href={viewLink("subjects")}>Check subjects</Link></div></>
          : monthInvoice ? <><p className="stu-glance-value">Invoiced · {formatRM(invoiceBalance(monthInvoice).total)}</p><p className="stu-glance-sub">#{monthInvoice.number} · {invoiceBalance(monthInvoice).due > 0 ? `${formatRM(invoiceBalance(monthInvoice).due)} unpaid` : "paid"}</p>
            <div className="stu-glance-actions"><Link className="ops-link text-sm" href={`/invoices/${monthInvoice.id}`}>Open invoice</Link></div></>
          : "total" in monthPreview ? <><p className="stu-glance-value">{formatRM(monthPreview.total)}</p><p className="stu-glance-sub">Not invoiced yet</p>
            <div className="stu-glance-actions">{canMonthly && <Link className="ops-button-secondary" href={`/invoices/monthly?month=${month}&student=${id}`}>Issue invoice</Link>}</div></> : null}
        </div>}
        {FEATURES.tuitionBilling && <div className="stu-glance-card">
          <p className="stu-glance-label">Subjects this month</p>
          <p className="stu-glance-value">{thisMonthSubjects.length ? `${thisMonthSubjects.length} subject${thisMonthSubjects.length === 1 ? "" : "s"}` : "None"}</p>
          <p className="stu-glance-sub">{thisMonthSubjects.join(", ") || (student.active ? "Assign subjects to bill this student" : "Not attending")}</p>
          {tab !== "subjects" && <div className="stu-glance-actions"><Link className="ops-link text-sm" href={viewLink("subjects")}>{thisMonthSubjects.length ? "View subjects" : "Assign subjects"}</Link></div>}
        </div>}
        <div className="stu-glance-card">
          <p className="stu-glance-label">Attendance</p>
          <p className="stu-glance-value">{attendanceStats.rate === null ? "No classes yet" : `${attendanceStats.rate}%`}</p>
          <p className="stu-glance-sub">{attendanceStats.total ? `${attendanceStats.attended} of ${attendanceStats.attended + attendanceStats.absent} attended${attendanceStats.lastAttended ? ` · last ${formatDateShort(attendanceStats.lastAttended)}` : ""}` : "Recorded classes appear here"}</p>
          {tab !== "attendance" && attendanceStats.total > 0 && <div className="stu-glance-actions"><Link className="ops-link text-sm" href={viewLink("attendance")}>View attendance</Link></div>}
        </div>
      </section>
      <section className="ops-card p-5 stu-profile">
        {canEdit && staff ? <StudentContactEditor compact action={updateStudentInPlace} initial={profile} /> : <StudentProfileFacts student={profile} />}
      </section>
      <div id="sections" className="min-w-0 space-y-4 stu-sections">
        <nav className="ops-tabs" aria-label="Student sections">
          {tabs.map(([key, label]) => <Link key={key} className="ops-tab" aria-current={tab === key ? "page" : undefined} href={`${viewLink(key)}#sections`}>{label}</Link>)}
        </nav>
        {tab === "subjects" && <EnrollmentPanel studentId={id} month={validMonth(sp.month ?? "") ? sp.month : undefined} canManage={staff && await hasPermission(user, "student.subject.manage")} canProgress={staff && await hasPermission(user, "student.progress")} />}
        {tab === "account" && (financeAccount ? <StudentAccountPanel studentId={id} canManage={canManageAccount} summary={false} invoiceHistory={invoiceHistory} activity={activity}
          navigation={<nav className="ops-tabs ops-subtabs" aria-label="Account activity"><Link className="ops-tab" aria-current={activity === "invoices" ? "page" : undefined} href={viewLink("account", "invoices")}>Invoices & receipts</Link><Link className="ops-tab" aria-current={activity === "payments" ? "page" : undefined} href={viewLink("account", "payments")}>Payments</Link></nav>} />
          : <div className="ops-card p-5">{invoiceHistory}</div>)}
        {tab === "family" && staff && <FamilyTab studentId={id} phoneKey={student.phoneKey} parentName={student.parentName} parentPhone={student.parentPhone} canEdit={canEdit} />}
        {tab === "attendance" && <AttendanceTab studentId={id} />}
        {tab === "remarks" && <RemarksThread studentId={id} staff={staff} viewerId={user.id} readAt={remarkReadAt} />}
        {tab === "history" && showHistory && <HistoryTab studentId={id} hiddenEntities={hiddenEntities} />}
      </div>
    </div>
  </>;
}

async function FamilyTab({ studentId, phoneKey, parentName, parentPhone, canEdit }: { studentId: string; phoneKey: string; parentName: string; parentPhone: string; canEdit: boolean }) {
  const [children, org, contacts] = await Promise.all([
    phoneKey ? prisma.student.findMany({ where: { phoneKey }, orderBy: { birthYear: "asc" }, select: { id: true, name: true, studentCode: true, birthYear: true, schoolLevel: true, status: true } }) : Promise.resolve([]),
    prisma.orgSettings.findUnique({ where: { id: 1 }, select: { parentPortalEnabled: true } }),
    prisma.studentContact.findMany({ where: { studentId }, orderBy: { createdAt: "asc" } }),
  ]);
  return <>
    <section className="ops-card overflow-hidden mb-5">
      <h2 className="ops-card-title">Contact numbers · {contacts.length + 1}<span className="ops-note">Any of these numbers finds this student and opens the parents page</span></h2>
      <ul className="divide-y divide-border">
        <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="min-w-0"><p className="text-sm font-medium tabular-nums">{parentPhone}</p><p className="ops-note">{parentName}</p></div>
          <span className="ops-pill" data-tone="brand">Main · groups the family</span>
        </li>
        {contacts.map(c => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="min-w-0"><p className="text-sm font-medium tabular-nums">{c.phone}</p><p className="ops-note">{[c.name, c.relation].filter(Boolean).join(" · ") || "No name recorded"}</p></div>
          {canEdit && <form action={removeStudentContact}><input type="hidden" name="contactId" value={c.id} /><button className="ops-link text-sm">Remove</button></form>}
        </li>)}
      </ul>
      {canEdit && <form action={addStudentContact} className="border-t border-border p-5">
        <input type="hidden" name="studentId" value={studentId} />
        <p className="text-sm font-semibold">Add another number</p>
        <div className="ops-filter-row mt-3">
          <label className="ops-label">Mobile<input className="ops-field" name="phone" type="tel" inputMode="tel" required maxLength={40} placeholder="012-345 6789" /></label>
          <label className="ops-label">Name (optional)<input className="ops-field" name="name" maxLength={160} placeholder="e.g. Tan Mei Ling" /></label>
          <label className="ops-label">Relation (optional)<input className="ops-field" name="relation" maxLength={60} placeholder="e.g. Mother" /></label>
          <div className="flex items-end"><button className="ops-button-secondary">Add number</button></div>
        </div>
        <p className="ops-note mt-3">To change the main number, use Edit profile. Brothers and sisters stay grouped by the main number.</p>
      </form>}
    </section>
    <section className="ops-card overflow-hidden">
      <h2 className="ops-card-title">Children in this family · {children.length}<span className="ops-note">Linked by the same parent mobile</span></h2>
      <ul className="divide-y divide-border">{children.map(c => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div className="min-w-0">{c.id === studentId ? <span className="text-sm font-medium">{c.name} (this student)</span> : <Link className="ops-link text-sm font-medium" href={`/students/${c.id}?tab=family`}>{c.name}</Link>}
          <p className="ops-note">{[c.studentCode, c.birthYear ? `Born ${c.birthYear}` : "Birth year not recorded", c.schoolLevel].filter(Boolean).join(" · ")}</p></div>
        <StatusPill status={c.status} /></li>)}</ul>
    </section>
    <p className="ops-note mt-3">{org?.parentPortalEnabled
      ? <>Parents see these children&apos;s invoices and receipts at <strong>/parents</strong> by entering the main mobile number and any one student ID above. An extra number works with this student&apos;s own ID.</>
      : <>Online invoices and receipts for parents are switched off in Settings → Organisation.</>}</p>
  </>;
}

async function AttendanceTab({ studentId }: { studentId: string }) {
  const records = await prisma.attendanceRecord.findMany({ where: { studentId, session: { status: "HELD" } }, include: { session: { include: { feePlan: { include: { subject: true } }, teacher: true, taughtBy: true } } }, orderBy: { session: { date: "desc" } }, take: 400 });
  const summary = attendanceSummary(records.map(r => ({ status: r.status, date: r.session.date })));
  // Nothing recorded yet: one plain line instead of four zero tiles and an empty table.
  if (!records.length) return <section className="ops-card p-5"><p className="text-sm font-medium">No classes recorded for this student yet.</p><p className="ops-note mt-1">Attendance appears here once a teacher records a class this student is in.</p></section>;
  return <div className="space-y-5">
    <div className="ops-metrics">
      {[["Classes recorded", summary.total], ["Attended", summary.attended], ["Absent", summary.absent], ["Attendance rate", summary.rate === null ? "—" : `${summary.rate}%`]].map(([label, value]) =>
        <div className="ops-metric" key={label}><p className="ops-metric-label">{label}</p><p className="ops-metric-value">{value}</p></div>)}
    </div>
    <section className="ops-card overflow-hidden">
      <h2 className="ops-card-title">Class attendance<span className="ops-note">{summary.late} late · {summary.excused} excused · last attended {summary.lastAttended ? readableDates(summary.lastAttended) : "—"}</span></h2>
      <div className="ops-scroll"><table className="ops-table ops-table-stack ops-table-rows"><thead><tr><th>Date</th><th>Class</th><th>Teacher</th><th>Status</th></tr></thead><tbody>
        {records.map(r => <tr key={r.id}><td className="tabular-nums">{formatDateShort(r.session.date)}</td><td>{r.session.feePlan.subject.name} · {r.session.feePlan.level}</td>
          <td>{r.session.taughtBy.name}{r.session.taughtById !== r.session.teacherId && <span className="block ops-note">Replacing {r.session.teacher.name}</span>}</td>
          <td><span className="ops-pill" data-tone={r.status === "PRESENT" ? "success" : r.status === "ABSENT" ? "danger" : r.status === "LATE" ? "warning" : undefined}>{ATTENDANCE_LABELS[r.status as keyof typeof ATTENDANCE_LABELS] ?? r.status}</span>{r.note && <span className="block ops-note">{r.note}</span>}</td></tr>)}
        {!records.length && <tr><td colSpan={4} className="ops-empty">No attendance has been marked for this student yet.</td></tr>}
      </tbody></table></div>
    </section>
  </div>;
}


async function HistoryTab({ studentId, hiddenEntities }: { studentId: string; hiddenEntities: string[] }) {
  const [events, audit] = await Promise.all([
    prisma.studentStatusEvent.findMany({ where: { studentId }, orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }] }),
    prisma.auditLog.findMany({ where: { studentId, entity: { notIn: hiddenEntities } }, orderBy: { createdAt: "desc" }, take: 200 }),
  ]);
  const when = (d: Date) => d.toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).replace("Sept", "Sep");
  return <div className="ops-split ops-split-even">
    <section className="ops-card overflow-hidden">
      <h2 className="ops-card-title">Status timeline<span className="ops-note">Join, stop, resume, leave</span></h2>
      {events.length ? <ol className="divide-y divide-border">{events.map(e => <li key={e.id} className="flex gap-4 px-5 py-4">
        <span className="w-24 shrink-0 text-sm tabular-nums text-muted">{readableDates(e.effectiveDate)}</span>
        <div className="min-w-0"><p className="text-sm font-medium">{transitionLabel(e.fromStatus, e.toStatus)}</p>
          <p className="ops-note">{e.fromStatus ? `${statusLabel(e.fromStatus)} → ` : ""}{statusLabel(e.toStatus)}{e.createdByName ? ` · by ${e.createdByName}` : ""}</p>
          {e.reason && <p className="mt-1 text-sm">“{e.reason}”</p>}</div></li>)}</ol>
        : <p className="ops-empty">No status changes recorded. Records imported before status tracking show their current status only.</p>}
    </section>
    <section className="ops-card overflow-hidden">
      <h2 className="ops-card-title">Change history<span className="ops-note">Who changed what, old and new values</span></h2>
      {audit.length ? <ol className="divide-y divide-border">{audit.map(a => { const changes = auditChanges(a.changes); return <li key={a.id} className="px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="text-sm font-medium">{summaryParts(a.summary).head}{summaryParts(a.summary).rest && <span className="block font-normal text-muted mt-0.5">{summaryParts(a.summary).rest}</span>}</p><p className="ops-note">{a.actorName} · {when(a.createdAt)}</p></div>
        {changes.length > 0 && <dl className="mt-2 grid gap-1 text-sm">{changes.map(c => <div key={c.field} className="ops-diff-row">
          <dt className="text-muted">{c.label}</dt><dd className="min-w-0 break-words"><span className="text-[var(--danger)] line-through decoration-1">{c.from ?? "empty"}</span> <span aria-hidden>→</span><span className="sr-only">changed to</span> <span className="font-medium text-[var(--success)]">{c.to ?? "empty"}</span></dd></div>)}</dl>}
        {a.reason && <p className="mt-2 text-sm text-muted">Reason: “{a.reason}”</p>}</li>; })}</ol>
        : <p className="ops-empty">No changes recorded since change tracking started.</p>}
    </section>
  </div>;
}

/** The banner shows only the first clause of an audit summary; the full entry is in History. */
function bannerHeadline(summary: string) {
  const cut = summary.search(/: |; | \(/);
  const head = cut > 0 ? summary.slice(0, cut) : summary;
  return head.length > 90 ? `${head.slice(0, 87)}…` : head;
}
