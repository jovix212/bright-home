import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { ExpenseForm } from "../ExpenseForm";
import { createExpense } from "@/app/actions/expenses";

export default async function NewExpensePage() {
  await requirePermission("expense.create");

  const categories = await prisma.expenseCategory.findMany({
    where: { active: true },
    orderBy: { sortOrder: "asc" },
  });

  return (
    <>
      <PageHeader narrow title="Record expense" subtitle="Enter the expense date, amount and payment details." />
      <div className="px-4 md:px-10 pb-12"><div className="max-w-3xl mx-auto">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <ExpenseForm action={createExpense} categories={categories} submitLabel="Record expense" />
        </div>
      </div></div>
    </>
  );
}
