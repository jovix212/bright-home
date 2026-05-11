import { prisma } from "@/lib/db";
import { createPreset, updatePreset, deletePreset } from "@/app/actions/presets";
import { formatRM } from "@/lib/format";

export default async function PresetsPage() {
  const presets = await prisma.lineItemPreset.findMany({
    orderBy: [{ active: "desc" }, { sortOrder: "asc" }],
  });

  return (
    <div className="space-y-6">

      {/* ── Add new preset ── */}
      <form
        action={createPreset}
        style={{ display: "grid", gridTemplateColumns: "1fr 140px 160px auto", gap: "0.75rem", alignItems: "end" }}
        className="rounded-2xl border border-border bg-[var(--surface)] p-5"
      >
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Description</label>
          <input
            name="description"
            required
            placeholder="e.g. Daycare Fee"
            className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand
                       focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Default price (RM)</label>
          <input
            name="defaultPrice"
            type="number"
            step="0.01"
            min="0"
            required
            className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand
                       focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Price label (display)</label>
          <input
            name="priceLabel"
            placeholder="e.g. RM650/12"
            className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand
                       focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition"
        >
          + Add preset
        </button>
      </form>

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
              <tr key={p.id} className="border-t border-border hover:bg-[var(--surface-soft)] transition-colors">
                <td className="px-5 py-2.5">
                  <form action={updatePreset} id={`u-${p.id}`} className="contents">
                    <input type="hidden" name="id" value={p.id} />
                    <input
                      name="description"
                      defaultValue={p.description}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border focus:border-brand
                                 focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
                    />
                  </form>
                </td>
                <td className="px-5 py-2.5">
                  <input
                    form={`u-${p.id}`}
                    name="defaultPrice"
                    type="number"
                    step="0.01"
                    defaultValue={p.defaultPrice}
                    className="w-28 px-2.5 py-1.5 rounded-lg border border-border focus:border-brand
                               focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
                  />
                </td>
                <td className="px-5 py-2.5">
                  <input
                    form={`u-${p.id}`}
                    name="priceLabel"
                    defaultValue={p.priceLabel ?? ""}
                    placeholder={formatRM(p.defaultPrice)}
                    className="w-36 px-2.5 py-1.5 rounded-lg border border-border focus:border-brand
                               focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
                  />
                </td>
                <td className="px-5 py-2.5">
                  <input
                    form={`u-${p.id}`}
                    name="active"
                    type="checkbox"
                    defaultChecked={p.active}
                    className="accent-[var(--brand)] h-4 w-4 rounded"
                  />
                </td>
                <td className="px-5 py-2.5 text-right whitespace-nowrap">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      form={`u-${p.id}`}
                      type="submit"
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition"
                    >
                      Save
                    </button>
                    <form action={deletePreset} className="inline">
                      <input type="hidden" name="id" value={p.id} />
                      <button className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 border border-red-200 hover:bg-red-50 transition">
                        Delete
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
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
