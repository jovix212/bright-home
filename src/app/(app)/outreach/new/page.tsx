import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { createOutreach } from "@/app/actions/outreach";
import { OutreachForm } from "../OutreachForm";

export default async function NewOutreachPage() {
  await requirePermission("outreach.create");
  const [sectors, methods] = await Promise.all([
    prisma.outreachSector.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.outreachContactMethod.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
  ]);

  return (
    <>
      <PageHeader narrow title="Add Outreach" subtitle="Log a new prospect contact." />
      <div className="ops-page ops-page-narrow">
        <OutreachForm
          action={createOutreach}
          sectors={sectors.map((sector) => sector.name)}
          contactMethods={methods.map((method) => method.name)}
        />
      </div>
    </>
  );
}
