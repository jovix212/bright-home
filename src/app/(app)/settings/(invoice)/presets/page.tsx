import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { PresetCreateForm } from "./PresetCreateForm";
import { PresetRow } from "./PresetRow";

export default async function PresetsPage() {
  requireFeature("invoicing");
  await requirePermission("preset.manage");
  const presets = await prisma.lineItemPreset.findMany({
    orderBy: [{ active: "desc" }, { sortOrder: "asc" }],
  });

  return (
    <div className="space-y-6">

      {/* ── Add new preset ── */}
      <PresetCreateForm />

      {/* ── Existing presets ── */}
      <section className="ops-card overflow-hidden">
        <h2 className="ops-card-title">Extra charges<span className="ops-note">Charges you can add to an invoice, such as registration or materials</span></h2>
        <div className="ops-scroll"><table className="ops-table ops-table-stack">
          <thead>
            <tr className="border-b border-border bg-[var(--surface-soft)]">
              <th className="text-left px-5 py-3 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Description</th>
              <th className="text-left px-5 py-3 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Price</th>
              <th className="text-left px-5 py-3 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Display label</th>
              <th className="text-left px-5 py-3 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Active</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {presets.map((p) => (
              <PresetRow
                key={p.id}
                id={p.id}
                description={p.description}
                defaultPrice={p.defaultPrice}
                priceLabel={p.priceLabel}
                active={p.active}
              />
            ))}
          </tbody>
        </table></div>

        {presets.length === 0 && (
          <p className="ops-empty text-sm">No extra charges yet. Add one above.</p>
        )}
      </section>

    </div>
  );
}
