import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { FeeMatrix } from "./FeeMatrix";
import { SettingsNavigation } from "@/components/SettingsNavigation";

export default async function SubjectFeesPage() {
  requireFeature("tuitionBilling"); await requirePermission("fee.manage");
  const subjects = await prisma.subject.findMany({ include: { plans: { include: { rates: { orderBy: { effectiveMonth: "desc" } } }, orderBy: { level: "asc" } } }, orderBy: { name: "asc" } });
  const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit" }).format(new Date());
  return <><PageHeader wide title="Subject fees" subtitle="Set monthly fees by subject and school level. Assign subjects from each student’s profile." /><SettingsNavigation />
    <div className="ops-page"><FeeMatrix subjects={subjects.map(s => ({ ...s, feePlans: s.plans }))} initialMonth={month} /></div>
  </>;
}
