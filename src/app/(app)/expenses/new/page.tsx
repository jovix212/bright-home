import { prisma } from "@/lib/db";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { ExpenseForm } from "../ExpenseForm";
import { createExpense } from "@/app/actions/expenses";
import { expenseListReturn, requireExpenseAccess } from "@/lib/expense-access";

export default async function NewExpensePage({ searchParams }: { searchParams: Promise<{ returnTo?: string; from?: string }> }) {
  await requireExpenseAccess("expense.create");
  const sp = await searchParams;
  const returnTo = expenseListReturn(sp.returnTo);
  // "Record this month's bill" on a recurring expense: copy everything except the date and receipt.
  const source = sp.from ? await prisma.expense.findUnique({ where: { id: sp.from } }) : null;
  const copy = source ? { category: source.category, vendor: source.vendor, description: source.description, amount: source.amount, paymentMethod: source.paymentMethod, isOneTime: false } : undefined;

  const categories = await prisma.expenseCategory.findMany({
    where: { active: true },
    orderBy: { sortOrder: "asc" },
  });

  return (
    <>
      <PageHeader narrow title="Record expense" subtitle={source ? `Copied from ${source.vendor}. Check the date and amount, then record it.` : "Enter the expense date, amount and payment details."} actions={<Link href={returnTo} className="ops-link text-sm">All expenses</Link>} />
      <div className="ops-page ops-page-narrow"><div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <ExpenseForm action={createExpense} categories={categories} expense={copy} submitLabel="Record expense" returnTo={returnTo} />
        </div>
      </div></div>
    </>
  );
}
