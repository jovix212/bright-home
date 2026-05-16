import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser, hasPermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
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

  const [canEdit, canDelete] = await Promise.all([
    hasPermission(user, "expense.edit"),
    hasPermission(user, "expense.delete"),
  ]);

  const userIds = [expense.createdById, expense.updatedById].filter(Boolean) as string[];
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
    : [];
  const userMap = Object.fromEntries(users.map((u) => [u.id, u.name]));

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
      <div className="px-10 pb-12 max-w-2xl">
        <ExpenseDetailClient
          expense={expense}
          categories={categories}
          canEdit={canEdit}
          canDelete={canDelete}
          creatorName={expense.createdById ? userMap[expense.createdById] : undefined}
          updaterName={expense.updatedById ? userMap[expense.updatedById] : undefined}
        />
      </div>
    </>
  );
}
