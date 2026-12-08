import { readableDates, summaryParts } from "@/lib/format";
import Link from "next/link";
import { AutoSubmitForm } from "@/components/operations/AutoSubmitForm";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { Pagination } from "@/components/Pagination";
import { pageNumber } from "@/lib/date-range";
import { auditChanges, daysAgo } from "@/lib/audit";
import { signInName } from "@/lib/teacher-code";

const PER_PAGE = 40;
const ENTITY_LABELS: Record<string, string> = {
  Student: "Student", Enrollment: "Subjects", TeachingAssignment: "Teaching", Payment: "Payment", Invoice: "Invoice",
  FeePlan: "Fee", Subject: "Subject", Teacher: "Teacher", TeacherStatement: "Teacher pay", ClassSession: "Class", Attendance: "Attendance",
  Expense: "Expense", User: "User", Permissions: "Permissions", Settings: "Settings", StudentImport: "Import", ParentAccess: "Parent access", Registration: "Online registration", Announcement: "Announcement",
};
const AREAS: Record<string, string[]> = {
  students: ["Student", "Enrollment", "TeachingAssignment", "StudentImport", "ParentAccess", "Registration"],
  money: ["Payment", "Invoice", "FeePlan", "Subject", "Expense"],
  teachers: ["Teacher", "TeacherStatement", "ClassSession", "Attendance"],
  access: ["User", "Permissions", "Settings"],
};

function when(d: Date) {
  return d.toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).replace("Sept", "Sep");
}
/** Sign-out rows are stored as "sign-out" (older) or "sign-out|<browser>". */
const isSignOut = (ua: string | null) => ua === "sign-out" || Boolean(ua?.startsWith("sign-out|"));
function device(raw: string | null) {
  const ua = raw?.startsWith("sign-out|") ? raw.slice(9) : raw === "sign-out" ? null : raw;
  if (!ua) return "—";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : "Other";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "Browser";
  return `${browser} · ${os}`;
}

export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("audit.view");
  const sp = await searchParams;
  const view = sp.view === "signins" ? "signins" : "changes";
  const page = pageNumber(sp.page);
  const q = (sp.q ?? "").trim().slice(0, 80);
  const tabs = <nav className="ops-tabs" aria-label="Activity views">
    <Link className="ops-tab" aria-current={view === "changes" ? "page" : undefined} href="/activity">Change history</Link>
    <Link className="ops-tab" aria-current={view === "signins" ? "page" : undefined} href="/activity?view=signins">Sign-in activity</Link>
  </nav>;
  if (view === "signins") {
    // Parent lookups (/parents) are counted in the same table for throttling; this view is staff sign-ins only.
    const where = { NOT: { email: { startsWith: "parent:" } }, ...(q ? { email: { contains: q, mode: "insensitive" as const } } : {}), ...(sp.failed === "1" ? { success: false } : {}) };
    const [events, total] = await Promise.all([prisma.loginEvent.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE }), prisma.loginEvent.count({ where })]);
    return <>
      <PageHeader wide title="Activity" subtitle="Who signed in, when, and from which device. Repeated failures lock that sign-in for 15 minutes." />
      <div className="ops-page space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">{tabs}
          <AutoSubmitForm className="ops-inline-form"><input type="hidden" name="view" value="signins" />
            <input className="ops-field" name="q" defaultValue={q} placeholder="Filter by email or Teacher ID" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="failed" value="1" defaultChecked={sp.failed === "1"} />Failed only</label>
            <button className="ops-button-secondary">Search</button></AutoSubmitForm></div>
        <section className="ops-card overflow-hidden"><div className="ops-scroll"><table className="ops-table ops-table-stack ops-table-rows"><thead><tr><th>When</th><th>Who</th><th>Result</th><th>Device</th><th>IP address</th></tr></thead><tbody>
          {events.map(e => <tr key={e.id}><td className="whitespace-nowrap">{when(e.createdAt)}</td><td>{signInName(e.email)}</td>
            <td>{isSignOut(e.userAgent) ? <span className="ops-pill">Signed out</span> : e.success ? <span className="ops-pill" data-tone="success">Signed in</span> : <span className="ops-pill" data-tone="danger">Failed</span>}</td>
            <td>{device(e.userAgent)}</td><td className="tabular-nums">{e.ip ?? "—"}</td></tr>)}
          {!events.length && <tr><td colSpan={5} className="ops-empty">No sign-in activity recorded yet.</td></tr>}
        </tbody></table></div></section>
        <Pagination page={page} totalPages={Math.ceil(total / PER_PAGE)} makeHref={p => `/activity?${new URLSearchParams({ view: "signins", ...(q ? { q } : {}), ...(sp.failed === "1" ? { failed: "1" } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`} />
      </div>
    </>;
  }
  const area = sp.area && sp.area in AREAS ? sp.area : "";
  // Searching a student's name or ID also finds every change filed under that student,
  // even when the summary itself doesn't repeat the name ("Updated school").
  const studentIds = q ? (await prisma.student.findMany({ where: { OR: [{ name: { contains: q, mode: "insensitive" } }, { studentCode: { equals: q, mode: "insensitive" } }] }, select: { id: true }, take: 200 })).map(s => s.id) : [];
  const where = { ...(area ? { entity: { in: AREAS[area] } } : {}), ...(q ? { OR: [{ summary: { contains: q, mode: "insensitive" as const } }, { actorName: { contains: q, mode: "insensitive" as const } }, { reason: { contains: q, mode: "insensitive" as const } }, ...(studentIds.length ? [{ studentId: { in: studentIds } }] : [])] } : {}) };
  const [entries, total] = await Promise.all([prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE }), prisma.auditLog.count({ where })]);
  const students = await prisma.student.findMany({ where: { id: { in: entries.map(e => e.studentId).filter((x): x is string => Boolean(x)) } }, select: { id: true, name: true } });
  const recent = daysAgo(1).getTime();
  return <>
    <PageHeader wide title="Activity" subtitle="Every recorded change: who changed what, the old and new values, and the reason given. The name is the person who was signed in, so give each person their own sign-in." />
    <div className="ops-page space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">{tabs}
        <AutoSubmitForm className="ops-inline-form"><select className="ops-field" name="area" defaultValue={area}><option value="">All areas</option><option value="students">Students & subjects</option><option value="money">Fees, invoices & payments</option><option value="teachers">Teachers & classes</option><option value="access">Users & settings</option></select><input className="ops-field" name="q" defaultValue={q} placeholder="Search change, person or reason" /><button className="ops-button-secondary">Search</button></AutoSubmitForm></div>
      <section className="ops-card overflow-hidden">
        <ol className="divide-y divide-border">{entries.map(e => { const changes = auditChanges(e.changes); const student = students.find(s => s.id === e.studentId); return <li key={e.id} className="ops-activity-row">
          <div className="ops-note tabular-nums">{when(e.createdAt)}{e.createdAt.getTime() > recent && <span className="ops-pill ml-2" data-tone="info">New</span>}</div>
          <div className="min-w-0">
            {(() => { const parts = summaryParts(e.summary); return <><p className="text-sm"><span className="ops-pill mr-2">{ENTITY_LABELS[e.entity] ?? e.entity}</span>{student ? <Link className="ops-link font-medium" href={`/students/${student.id}?tab=history`}>{student.name}</Link> : null}{student ? " · " : ""}<span className="font-medium">{parts.head}</span></p>{parts.rest && <p className="mt-1 text-sm text-muted">{parts.rest}</p>}</>; })()}
            {changes.length > 0 && <dl className="mt-2 grid gap-1 text-sm">{changes.map(c => <div key={c.field} className="ops-diff-row"><dt className="text-muted">{c.label}</dt><dd className="min-w-0 break-words"><span className="text-[var(--danger)] line-through decoration-1">{c.from ? readableDates(c.from) : "empty"}</span> → <span className="font-medium text-[var(--success)]">{c.to ? readableDates(c.to) : "empty"}</span></dd></div>)}</dl>}
            {e.reason && <p className="mt-1 text-sm text-muted">Reason: “{e.reason}”</p>}
          </div>
          <div className="text-sm text-muted">{e.actorName}</div>
        </li>; })}
        {!entries.length && <li className="ops-empty">No changes recorded yet. Change tracking starts from this release.</li>}</ol>
      </section>
      <Pagination page={page} totalPages={Math.ceil(total / PER_PAGE)} makeHref={p => `/activity?${new URLSearchParams({ ...(area ? { area } : {}), ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`} />
    </div>
  </>;
}
