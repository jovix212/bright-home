import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { createInvoice } from "@/app/actions/invoices";
import { NewInvoiceForm } from "./NewInvoiceForm";

export default async function NewInvoicePage() {
  await requirePermission("invoice.create");
  const [students, presets] = await Promise.all([
    prisma.student.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    prisma.lineItemPreset.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="New invoice"
        subtitle="Pick one student or many — bulk creates one invoice per student."
      />
      <div className="px-4 md:px-10 pb-12 max-w-5xl mx-auto">
        <NewInvoiceForm
          action={createInvoice}
          students={students.map((s) => ({ id: s.id, name: s.name, parentName: s.parentName }))}
          presets={presets.map((p) => ({
            id: p.id,
            description: p.description,
            defaultPrice: p.defaultPrice,
            priceLabel: p.priceLabel,
          }))}
        />
      </div>
    </>
  );
}
