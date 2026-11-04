import { prisma } from "@/lib/db";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { ExpenseForm } from "../ExpenseForm";
import { createExpense } from "@/app/actions/expenses";
import { expenseListReturn, requireExpenseAccess } from "@/lib/expense-access";

export default async function NewExpensePage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  await requireExpenseAccess("expense.create");
  const returnTo = expenseListReturn((await searchParams).returnTo);

  const categories = await prisma.expenseCategory.findMany({
    where: { active: true },
    orderBy: { sortOrder: "asc" },
  });

  return (
    <>
      <PageHeader narrow title="Record expense" subtitle="Enter the expense date, amount and payment details." actions={<Link href={returnTo} className="ops-link text-sm">All expenses</Link>} />
      <div className="ops-page ops-page-narrow"><div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <ExpenseForm action={createExpense} categories={categories} submitLabel="Record expense" returnTo={returnTo} />
        </div>
      </div></div>
    </>
  );
}
