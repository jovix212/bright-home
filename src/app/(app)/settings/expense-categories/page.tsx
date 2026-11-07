import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import {
  createExpenseCategory,
  updateExpenseCategory,
  deleteExpenseCategory,
} from "@/app/actions/expenses";
import { DeleteCategoryButton } from "./DeleteCategoryButton";
import { SettingsNavigation } from "@/components/SettingsNavigation";

export default async function ExpenseCategoriesPage() {
  await requirePermission("preset.manage");

  const categories = await prisma.expenseCategory.findMany({
    orderBy: { sortOrder: "asc" },
  });

  return (
    <>
      <PageHeader wide title="Expense categories" subtitle="The categories staff pick from when recording an expense. Switching one off hides it from new expenses; past expenses keep it." />
      <SettingsNavigation />

      <div className="ops-page space-y-5">
        <section className="ops-card overflow-hidden">
          <h2 className="ops-card-title">Categories<span className="ops-note">{categories.length} in total</span></h2>
          {categories.length === 0 ? (
            <p className="ops-empty text-sm">No categories yet. Add one below.</p>
          ) : (
            <div className="ops-scroll"><table className="ops-table ops-table-stack">
              <thead><tr><th>Name</th><th>Status</th><th><span className="sr-only">Delete</span></th></tr></thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <form action={updateExpenseCategory} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="id" value={c.id} />
                        <input name="name" defaultValue={c.name} aria-label={`Name of ${c.name}`} className="ops-field max-w-xs" />
                        <button type="submit" className="ops-button-secondary">Save</button>
                      </form>
                    </td>
                    <td>
                      <form action={updateExpenseCategory} className="flex flex-wrap items-center gap-3">
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="active" value={String(!c.active)} />
                        <span className="ops-pill" data-tone={c.active ? "success" : undefined}>{c.active ? "In use" : "Switched off"}</span>
                        <button type="submit" className="ops-link text-sm">{c.active ? "Switch off" : "Switch on"}</button>
                      </form>
                    </td>
                    <td className="text-right">
                      <DeleteCategoryButton id={c.id} name={c.name} action={deleteExpenseCategory} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </section>

        <section className="ops-card p-5 space-y-3">
          <h2 className="text-base font-semibold">Add a category</h2>
          <form action={createExpenseCategory} className="flex flex-wrap gap-2">
            <input name="name" required aria-label="New category name" placeholder="e.g. Utilities, Supplies, Rent" className="ops-field max-w-sm" />
            <button type="submit" className="ops-button-primary">Add category</button>
          </form>
        </section>
      </div>
    </>
  );
}
