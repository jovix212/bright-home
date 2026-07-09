import { prisma } from "@/lib/db";
import { PresetCreateForm } from "./PresetCreateForm";
import { PresetRow } from "./PresetRow";

export default async function PresetsPage() {
  const presets = await prisma.lineItemPreset.findMany({
    orderBy: [{ active: "desc" }, { sortOrder: "asc" }],
  });

  return (
    <div className="space-y-6">

      {/* ── Add new preset ── */}
      <PresetCreateForm />

      {/* ── Existing presets ── */}
      <div className="rounded-2xl border border-border bg-[var(--surface)] overflow-hidden">
        <table className="w-full text-sm">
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
        </table>

        {presets.length === 0 && (
          <div className="text-center py-12 text-[var(--muted)] text-sm">
            No presets yet. Add one above.
          </div>
        )}
      </div>

    </div>
  );
}
