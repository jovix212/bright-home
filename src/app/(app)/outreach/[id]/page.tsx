import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { hasPermission, requirePermission } from "@/lib/auth";
import { loadCreators } from "@/lib/users";
import { deleteOutreach, updateOutreach } from "@/app/actions/outreach";
import { OutreachDetailClient } from "./OutreachDetailClient";

export default async function OutreachDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("outreach.view");
  const { id } = await params;

  const [record, sectors, methods, auditLogs, canEdit, canDelete] = await Promise.all([
    prisma.outreach.findUnique({ where: { id } }),
    prisma.outreachSector.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.outreachContactMethod.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.outreachAuditLog.findMany({ where: { outreachId: id }, orderBy: { createdAt: "desc" } }),
    hasPermission(user, "outreach.edit"),
    hasPermission(user, "outreach.delete"),
  ]);

  if (!record) notFound();

  const creators = await loadCreators([
    record.contactedById,
    record.createdById,
    record.updatedById,
    ...auditLogs.map((log) => log.changedById),
  ]);

  return (
    <OutreachDetailClient
      record={{
        id: record.id,
        businessName: record.businessName,
        contactName: record.contactName,
        phone: record.phone ?? "",
        email: record.email ?? "",
        website: record.website,
        sector: record.sector,
        source: record.source,
        status: record.status,
        remarks: record.remarks,
        date: record.date.toISOString().slice(0, 10),
        contactedById: record.contactedById,
        createdById: record.createdById,
        updatedById: record.updatedById,
        createdAt: record.createdAt.toISOString(),
        updatedAt: record.updatedAt.toISOString(),
      }}
      sectors={sectors.map((sector) => sector.name)}
      contactMethods={methods.map((method) => method.name)}
      creators={[...creators.entries()]}
      auditLogs={auditLogs.map((log) => ({
        id: log.id,
        oldStatus: log.oldStatus,
        newStatus: log.newStatus,
        changedById: log.changedById,
        createdAt: log.createdAt.toISOString(),
      }))}
      canEdit={canEdit}
      canDelete={canDelete}
      updateAction={updateOutreach}
      deleteAction={deleteOutreach}
    />
  );
}
