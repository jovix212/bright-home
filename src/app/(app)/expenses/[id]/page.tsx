import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser, hasPermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { loadCreators } from "@/lib/users";
import { ExpenseDetailClient } from "./ExpenseDetailClient";

export default async function ExpenseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;

  const [expense, categories] = await Promise.all([
    prisma.expense.findUnique({ where: { id } }),
    prisma.expenseCategory.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
  ]);

  if (!expense) notFound();

  const [canEdit, canDelete, creators] = await Promise.all([
    hasPermission(user, "expense.edit"),
    hasPermission(user, "expense.delete"),
    loadCreators([expense.createdById, expense.updatedById]),
  ]);

  return (
    <>
      <PageHeader
        title="Expense Detail"
        actions={
          <Link href="/expenses" className="text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition">
            ← All expenses
          </Link>
        }
      />
      <div className="px-4 md:px-10 pb-12 max-w-2xl">
        <ExpenseDetailClient
          expense={expense}
          categories={categories}
          canEdit={canEdit}
          canDelete={canDelete}
          creator={expense.createdById ? creators.get(expense.createdById) : undefined}
          updater={expense.updatedById ? creators.get(expense.updatedById) : undefined}
        />
      </div>
    </>
  );
}
