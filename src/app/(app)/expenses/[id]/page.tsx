import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { loadCreators } from "@/lib/users";
import { ExpenseDetailClient } from "./ExpenseDetailClient";
import { expenseEditorData, expenseListReturn, requireExpenseAccess } from "@/lib/expense-access";
import { ExpenseEditorProvider } from "@/components/operations/ExpenseEditor";

export default async function ExpenseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const user = await requireExpenseAccess();
  const { id } = await params;
  const returnTo = expenseListReturn((await searchParams).returnTo);

  const [expense, canEdit, canDelete, canCreate] = await Promise.all([
    prisma.expense.findUnique({ where: { id } }), hasPermission(user, "expense.edit"), hasPermission(user, "expense.delete"), hasPermission(user, "expense.create"),
  ]);

  if (!expense) notFound();

  const [categories, creators] = await Promise.all([
    canEdit ? prisma.expenseCategory.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }) : Promise.resolve([]),
    loadCreators([expense.createdById, expense.updatedById]),
  ]);

  return (
    <ExpenseEditorProvider records={[expenseEditorData(expense)]} categories={categories} canEdit={canEdit} returnTo={returnTo}>
      <PageHeader
        narrow
        title="Expense details"
        actions={
          <Link href={returnTo} className="text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition">
            ← All expenses
          </Link>
        }
      />
      <div className="ops-page ops-page-narrow"><div>
        <ExpenseDetailClient
          expense={expense}
          canEdit={canEdit}
          canDelete={canDelete}
          canCreate={canCreate}
          creator={expense.createdById ? creators.get(expense.createdById) : undefined}
          updater={expense.updatedById ? creators.get(expense.updatedById) : undefined}
        />
      </div></div>
    </ExpenseEditorProvider>
  );
}
