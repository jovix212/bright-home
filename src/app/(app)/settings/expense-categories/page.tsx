import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import {
  createExpenseCategory,
  updateExpenseCategory,
  deleteExpenseCategory,
} from "@/app/actions/expenses";

export default async function ExpenseCategoriesPage() {
  await requirePermission("preset.manage");

  const categories = await prisma.expenseCategory.findMany({
    orderBy: { sortOrder: "asc" },
  });

  return (
    <>
      <PageHeader title="Expense Categories" />

      <div className="px-10 pb-12 max-w-2xl space-y-8">
        {/* Category list */}
        <section>
          {categories.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No categories yet. Add one below.</p>
          ) : (
            <div className="rounded-2xl border border-[var(--border)] overflow-hidden">
              <table className="w-full text-sm bg-[var(--surface)]">
                <thead>
                  <tr className="bg-[var(--surface-soft)] border-b border-[var(--border)]">
                    <th className="text-left px-5 py-3 text-[10px] font-semibold text-[var(--muted-soft)] uppercase tracking-wider">Name</th>
                    <th className="text-left px-5 py-3 text-[10px] font-semibold text-[var(--muted-soft)] uppercase tracking-wider">Status</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {categories.map((c) => (
                    <tr key={c.id}>
                      <td className="px-5 py-3">
                        <form action={updateExpenseCategory} className="flex items-center gap-2">
                          <input type="hidden" name="id" value={c.id} />
                          <input
                            name="name"
                            defaultValue={c.name}
                            className="px-2 py-1 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)] w-44"
                          />
                          <button type="submit" className="text-xs text-[var(--brand)] hover:underline">Save</button>
                        </form>
                      </td>
                      <td className="px-5 py-3">
                        <form action={updateExpenseCategory}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="active" value={String(!c.active)} />
                          <button
                            type="submit"
                            className={`text-xs px-2.5 py-1 rounded-full font-medium transition ${
                              c.active
                                ? "bg-green-50 text-green-700 hover:bg-green-100"
                                : "bg-[var(--surface-soft)] text-[var(--muted)] hover:bg-[var(--border)]"
                            }`}
                          >
                            {c.active ? "Active" : "Inactive"}
                          </button>
                        </form>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <form action={deleteExpenseCategory}>
                          <input type="hidden" name="id" value={c.id} />
                          <button
                            type="submit"
                            className="text-xs text-red-500 hover:text-red-700 transition"
                            onClick={(e) => { if (!confirm(`Delete "${c.name}"?`)) e.preventDefault(); }}
                          >
                            Delete
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Add category */}
        <section>
          <h2 className="text-sm font-semibold text-[var(--foreground)] mb-3">Add Category</h2>
          <form action={createExpenseCategory} className="flex gap-2">
            <input
              name="name"
              required
              placeholder="e.g. Utilities, Supplies, Rent"
              className="flex-1 px-3 py-2 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]"
            />
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition"
            >
              Add
            </button>
          </form>
        </section>
      </div>
    </>
  );
}
