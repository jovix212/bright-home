import { myMonth } from "@/lib/malaysia-date";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { FeeMatrix } from "./FeeMatrix";
import { SettingsNavigation } from "@/components/SettingsNavigation";
import { auditChanges } from "@/lib/audit";
import { PhoneFeeForm } from "./PhoneFeeForm";

export default async function SubjectFeesPage() {
  requireFeature("tuitionBilling"); await requirePermission("fee.manage");
  const subjects = await prisma.subject.findMany({ include: { plans: { include: { rates: { orderBy: { effectiveMonth: "desc" } } }, orderBy: { level: "asc" } }, _count: { select: { enrollments: true } } }, orderBy: { name: "asc" } });
  const changes = await prisma.auditLog.findMany({ where: { entity: { in: ["FeePlan", "Subject"] } }, orderBy: { createdAt: "desc" }, take: 30 });
  const month = myMonth();
  return <><PageHeader wide title="Subject fees" subtitle="Set monthly fees by subject and school level. Assign subjects from each student’s profile." /><SettingsNavigation />
    <div className="ops-page"><div className="space-y-5"><div className="bh-phone-only space-y-3"><p className="ops-note">The full price grid is easier on a computer. On a phone, set one fee at a time here.</p><PhoneFeeForm subjects={subjects.filter(sub => sub.active).map(sub => ({ id: sub.id, name: sub.name }))} initialMonth={month} /></div><div className="bh-desk-only"><FeeMatrix subjects={subjects.map(s => ({ ...s, feePlans: s.plans, used: s._count.enrollments > 0 }))} initialMonth={month} /></div>
      <section className="ops-card overflow-hidden"><h2 className="ops-card-title">Fee change history<span className="ops-note">Who changed which price, from what to what, and why · latest 30</span></h2>
        <div className="ops-scroll max-h-72 overflow-y-auto"><table className="ops-table ops-table-stack"><thead><tr><th>When</th><th>Change</th><th>Old → new</th><th>By</th><th>Reason</th></tr></thead><tbody>
          {changes.map(c => { const diff = auditChanges(c.changes)[0]; return <tr key={c.id}><td className="whitespace-nowrap">{c.createdAt.toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).replace("Sept", "Sep")}</td>
            <td>{c.summary}</td><td className="whitespace-nowrap">{diff ? <><span className="text-muted">{diff.from ?? "No price"}</span> → <strong>{diff.to ?? "—"}</strong></> : "—"}</td><td>{c.actorName}</td><td>{c.reason ?? <span className="text-muted">—</span>}</td></tr>; })}
          {!changes.length && <tr><td colSpan={5} className="ops-empty">No fee changes recorded since change tracking started. Earlier prices are kept in each subject’s price history.</td></tr>}
        </tbody></table></div></section></div></div>
  </>;
}
