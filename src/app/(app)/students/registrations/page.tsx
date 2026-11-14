import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { FEATURES } from "@/config/features";
import { PageHeader } from "@/components/PageHeader";
import { requestOrigin } from "@/lib/request-origin";
import { possibleDuplicates } from "@/lib/registration-server";
import { approveRegistration, declineRegistration } from "@/app/actions/registration";
import { GENDER_LABELS } from "@/lib/student-lifecycle";

const when = (d: Date) => new Intl.DateTimeFormat("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(d).replace("Sept", "Sep");

/** Staff review of what parents sent from /register: approve (creates the student) or decline. */
export default async function RegistrationsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  if (!FEATURES.students) notFound();
  const user = await requirePermission("student.create");
  if (user.role === "TEACHER") notFound();
  const decided = (await searchParams).show === "decided";
  const [org, pending, history, origin] = await Promise.all([
    prisma.orgSettings.findUnique({ where: { id: 1 }, select: { registrationEnabled: true } }),
    prisma.registrationRequest.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, take: 100 }),
    decided ? prisma.registrationRequest.findMany({ where: { status: { not: "PENDING" } }, orderBy: { decidedAt: "desc" }, take: 100 }) : Promise.resolve([]),
    requestOrigin(),
  ]);
  const matches = await Promise.all(pending.map(r => possibleDuplicates(r)));
  const link = `${origin ?? ""}/register`;
  return <>
    <PageHeader wide title="Online registrations" subtitle="Parents fill in the form themselves. Nothing joins the student list until you approve it."
      actions={<Link className="ops-button-secondary" href="/students">All students</Link>} />
    <div className="ops-page space-y-5">
      <div className="ops-banner" data-tone={org?.registrationEnabled ? undefined : "warning"}>
        <span className="ops-pill" data-tone={org?.registrationEnabled ? "success" : "warning"}>{org?.registrationEnabled ? "Form is open" : "Form is closed"}</span>
        <span className="text-sm min-w-0" style={{ flex: "1 1 16rem" }}>{org?.registrationEnabled
          ? <>Send parents this link, or print it as a QR code: <strong className="break-all">{link}</strong></>
          : <>Parents see “not open right now” at <strong className="break-all">{link}</strong>.{user.role === "OWNER" ? " Switch it on in Settings → Organisation → Security & Parent Access." : " The Super Admin can switch it on in Settings."}</>}</span>
        {user.role === "OWNER" && <Link className="ops-link text-sm" href="/settings/org">Settings</Link>}
      </div>

      <nav className="ops-tabs" aria-label="Registrations">
        <Link className="ops-tab" aria-current={decided ? undefined : "page"} href="/students/registrations">Waiting · {pending.length}</Link>
        <Link className="ops-tab" aria-current={decided ? "page" : undefined} href="/students/registrations?show=decided">Approved & declined</Link>
      </nav>

      {!decided && (pending.length === 0 ? <div className="ops-card ops-empty text-sm">No registrations are waiting.</div> : <ul className="space-y-4">{pending.map((r, i) => {
        const dup = matches[i];
        const facts: [string, string][] = [
          ["Born", r.dateOfBirth ?? String(r.birthYear ?? "—")], ["Gender", r.gender ? GENDER_LABELS[r.gender] ?? r.gender : "—"],
          ["Standard / form", r.schoolLevel ?? "—"], ["School", r.school ?? "—"],
          ["Parent", r.parentName], ["Mobile", r.parentPhone], ["Email", r.parentEmail ?? "—"],
          ["Second contact", r.secondPhone ? [r.secondPhone, r.secondName, r.secondRelation].filter(Boolean).join(" · ") : "—"],
          ["Subjects asked for", r.subjects ?? "—"], ["Promotions", r.marketingConsent ? "Agreed" : "Not agreed"],
        ];
        return <li key={r.id} className="ops-card p-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">{r.name}{r.chineseName ? ` · ${r.chineseName}` : ""}</h2>
            <p className="ops-note">Sent {when(r.createdAt)}</p>
          </div>
          <dl className="ops-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            {r.address && <div className="ops-facts-wide"><dt>Address</dt><dd>{r.address}</dd></div>}
            {r.notes && <div className="ops-facts-wide"><dt>Note from the parent</dt><dd className="whitespace-pre-wrap">{r.notes}</dd></div>}
          </dl>
          {dup.length > 0 && <div className="ops-banner items-start" data-tone="warning">
            <span className="ops-pill" data-tone="warning">Check first</span>
            <span className="text-sm min-w-0" style={{ flex: "1 1 14rem" }}>This may already be a student: {dup.slice(0, 3).map((m, n) => <span key={m.id}>{n > 0 && "; "}<Link className="ops-link" href={`/students/${m.id}`}>{m.name}{m.code ? ` (${m.code})` : ""}</Link> — {m.reasons.join(", ").toLowerCase()}</span>)}.</span>
          </div>}
          <div className="reg-decide border-t border-border pt-4">
            <form action={approveRegistration} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="id" value={r.id} />
              {dup.length > 0 && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirmDifferent" value="yes" required />This is a different student</label>}
              <button className="ops-button-primary">Approve and add student</button>
            </form>
            <form action={declineRegistration} className="flex items-center gap-2 min-w-0">
              <input type="hidden" name="id" value={r.id} />
              <input className="ops-field reg-reason" name="reason" maxLength={300} placeholder="Reason (optional)" aria-label="Reason for declining" />
              <button className="ops-button-secondary ops-button-danger">Decline</button>
            </form>
          </div>
        </li>;
      })}</ul>)}

      {decided && <section className="ops-card overflow-hidden">
        <h2 className="ops-card-title">Approved & declined<span className="ops-note">Latest {history.length}</span></h2>
        {history.length === 0 ? <p className="ops-empty text-sm">Nothing has been approved or declined yet.</p> :
          <div className="ops-scroll"><table className="ops-table ops-table-stack"><thead><tr><th>Student</th><th>Parent</th><th>Sent</th><th>Decision</th></tr></thead><tbody>
            {history.map(r => <tr key={r.id}>
              <td>{r.studentId ? <Link className="ops-link font-medium" href={`/students/${r.studentId}`}>{r.name}</Link> : <span className="font-medium">{r.name}</span>}</td>
              <td data-label="Parent">{r.parentName}<span className="block ops-note">{r.parentPhone}</span></td>
              <td data-label="Sent" className="whitespace-nowrap">{when(r.createdAt)}</td>
              <td data-label="Decision"><span className="ops-pill" data-tone={r.status === "APPROVED" ? "success" : "danger"}>{r.status === "APPROVED" ? "Approved" : "Declined"}</span>
                <span className="block ops-note mt-1">{r.decidedByName}{r.decidedAt ? ` · ${when(r.decidedAt)}` : ""}</span>{r.declineReason && <span className="block ops-note">“{r.declineReason}”</span>}</td>
            </tr>)}
          </tbody></table></div>}
      </section>}
    </div>
  </>;
}
