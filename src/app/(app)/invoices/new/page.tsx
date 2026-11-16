import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { createInvoice } from "@/app/actions/invoices";
import { NewInvoiceForm } from "./NewInvoiceForm";

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  await requirePermission("invoice.create");
  const { student } = await searchParams;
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
        title="One-off invoice"
        subtitle="For a charge outside the monthly fees, such as a holiday course or books. Pick one student or many; each gets their own invoice."
      />
      <div className="ops-page">
        <NewInvoiceForm
          action={createInvoice}
          students={students.map((s) => ({ id: s.id, name: s.name, parentName: s.parentName }))}
          initialSelected={students.some((s) => s.id === student) ? [student!] : []}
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
