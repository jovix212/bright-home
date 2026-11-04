import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { SettingsNavigation } from "@/components/SettingsNavigation";
import { DeleteCategoryButton } from "../expense-categories/DeleteCategoryButton";
import {
  createOutreachContactMethod,
  createOutreachSector,
  deleteOutreachContactMethod,
  deleteOutreachSector,
  updateOutreachContactMethod,
  updateOutreachSector,
} from "@/app/actions/outreach";

interface ListItem {
  id: string;
  name: string;
  active: boolean;
}

function ListSection({
  title,
  placeholder,
  items,
  createAction,
  updateAction,
  deleteAction,
}: {
  title: string;
  placeholder: string;
  items: ListItem[];
  createAction: (formData: FormData) => Promise<void>;
  updateAction: (formData: FormData) => Promise<void>;
  deleteAction: (formData: FormData) => Promise<void>;
}) {
  return (
    <section className="space-y-4">
      <h2 className="text-sm font-semibold text-[var(--foreground)]">{title}</h2>

      <form action={createAction} className="flex items-end gap-3 rounded-2xl border border-border bg-[var(--surface)] p-5">
        <div className="flex-1">
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">New name</label>
          <input
            name="name"
            required
            placeholder={placeholder}
            className="w-full px-3 py-2 rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] focus:ring-2 focus:ring-[var(--brand)] outline-none text-sm transition"
          />
        </div>
        <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition">
          + Add
        </button>
      </form>

      <div className="rounded-2xl border border-border bg-[var(--surface)] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-[var(--surface-soft)]">
              <th className="text-left px-5 py-3 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Name</th>
              <th className="text-left px-5 py-3 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Status</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-[var(--surface-soft)] transition-colors">
                <td className="px-5 py-3">
                  <form action={updateAction} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="active" value={String(item.active)} />
                    <input
                      name="name"
                      defaultValue={item.name}
                      className="w-full max-w-xs px-2.5 py-1.5 rounded-lg ring-1 ring-[var(--border)] bg-[var(--surface)] focus:ring-2 focus:ring-[var(--brand)] outline-none text-sm transition"
                    />
                    <button type="submit" className="text-xs text-[var(--brand-dark)] hover:underline">Save</button>
                  </form>
                </td>
                <td className="px-5 py-3">
                  <form action={updateAction}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="name" value={item.name} />
                    <input type="hidden" name="active" value={String(!item.active)} />
                    <button
                      type="submit"
                      className="text-xs px-2.5 py-1 rounded-full font-medium transition"
                      style={{
                        color: item.active ? "var(--success)" : "var(--muted)",
                        background: item.active ? "rgba(34,197,94,0.12)" : "var(--surface-soft)",
                      }}
                    >
                      {item.active ? "Active" : "Inactive"}
                    </button>
                  </form>
                </td>
                <td className="px-5 py-3 text-right">
                  <DeleteCategoryButton id={item.id} name={item.name} action={deleteAction} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && (
          <div className="text-center py-12 text-[var(--muted)] text-sm">Nothing here yet. Add one above.</div>
        )}
      </div>
    </section>
  );
}

export default async function OutreachListsPage() {
  await requirePermission("outreach.edit");
  const [sectors, methods] = await Promise.all([
    prisma.outreachSector.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }] }),
    prisma.outreachContactMethod.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }] }),
  ]);

  return (
    <>
      <PageHeader narrow title="Outreach Lists" subtitle="Manage the sectors and contact methods used by the outreach pipeline." />
      <SettingsNavigation />
      <div className="ops-page ops-page-narrow space-y-10">
        <ListSection
          title="Sectors"
          placeholder="e.g. Professional Services"
          items={sectors}
          createAction={createOutreachSector}
          updateAction={updateOutreachSector}
          deleteAction={deleteOutreachSector}
        />
        <ListSection
          title="Contact Methods"
          placeholder="e.g. WhatsApp"
          items={methods}
          createAction={createOutreachContactMethod}
          updateAction={updateOutreachContactMethod}
          deleteAction={deleteOutreachContactMethod}
        />
      </div>
    </>
  );
}
