"use client";
import { myDay } from "@/lib/malaysia-date";
import { submitKeepingInput } from "@/components/form/useSavedAction";
import { DatePicker } from "@/components/form/DatePicker";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useActionState } from "react";
import { formatRM } from "@/lib/format";
import { ActionState, idleState } from "@/lib/forms";
import { FormError } from "@/components/form/FormError";

interface StudentLite { id: string; name: string; parentName: string; }
interface PresetLite   { id: string; description: string; defaultPrice: number; priceLabel: string | null; }
interface Item         { description: string; unitPrice: number; quantity: number; unitPriceLabel: string; }

const today = () => myDay();

function CreateButton({ count, disabled, pending }: { count: number; disabled: boolean; pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      aria-busy={pending}
      className="px-5 py-2.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium transition"
    >
      {pending ? "Creating…" : count > 1 ? `Create ${count} invoices` : "Create invoice"}
    </button>
  );
}

export function NewInvoiceForm({
  action,
  students,
  presets,
  initialSelected = [],
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  students: StudentLite[];
  presets: PresetLite[];
  initialSelected?: string[];
}) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [studentQuery, setStudentQuery] = useState("");
  const [items, setItems] = useState<Item[]>([]);

  const filteredStudents = useMemo(() => {
    const q = studentQuery.toLowerCase().trim();
    if (!q) return students;
    return students.filter(
      (s) => s.name.toLowerCase().includes(q) || s.parentName.toLowerCase().includes(q),
    );
  }, [studentQuery, students]);

  const total = items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);

  function toggleStudent(id: string) {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }
  function addPreset(preset: PresetLite) {
    setItems((cur) => [...cur, { description: preset.description, unitPrice: preset.defaultPrice, quantity: 1, unitPriceLabel: preset.priceLabel ?? "" }]);
  }
  function addBlank() {
    setItems((cur) => [...cur, { description: "", unitPrice: 0, quantity: 1, unitPriceLabel: "" }]);
  }
  function updateItem(idx: number, patch: Partial<Item>) {
    setItems((cur) => cur.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }
  function removeItem(idx: number) {
    setItems((cur) => cur.filter((_, i) => i !== idx));
  }

  const inputCls = "w-full px-3 py-2 rounded-lg border border-border focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition";
  const cellInputCls = "w-full px-2.5 py-1.5 rounded-lg border border-border focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition";

  return (
    <form action={formAction} onSubmit={submitKeepingInput(formAction, pending)} className="space-y-5">
      <FormError message={state.status === "error" ? state.message : undefined} />
      {/* Hidden inputs */}
      {selected.map((id) => (
        <input key={id} type="hidden" name="studentId" value={id} />
      ))}
      {items.map((it, i) => (
        <div key={`hi-${i}`} className="hidden">
          <input name="itemDescription"  value={it.description}    readOnly />
          <input name="itemUnitPrice"    value={it.unitPrice}      readOnly />
          <input name="itemQuantity"     value={it.quantity}       readOnly />
          <input name="itemPriceLabel"   value={it.unitPriceLabel} readOnly />
        </div>
      ))}

      {/* ── Students ── */}
      <section className="rounded-2xl border border-border bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            Students{" "}
            {selected.length > 0 && (
              <span className="ml-1.5 text-xs font-medium px-1.5 py-0.5 rounded-full bg-[var(--brand)] text-white">
                {selected.length}
              </span>
            )}
          </h2>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSelected(filteredStudents.map((s) => s.id))}
              className="text-xs text-[var(--brand-dark)] hover:underline">
              Select all
            </button>
            <button type="button" onClick={() => setSelected([])}
              className="text-xs text-[var(--muted)] hover:underline">
              Clear
            </button>
          </div>
        </div>

        <input
          value={studentQuery}
          onChange={(e) => setStudentQuery(e.target.value)}
          placeholder="Search students…"
          className={`${inputCls} mb-3`}
        />

        <div className="overflow-y-auto" style={{ maxHeight: 200 }}>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-1.5 p-0.5">
            {filteredStudents.map((s) => {
              const on = selected.includes(s.id);
              return (
                <label
                  key={s.id}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer transition select-none ${
                    on
                      ? "bg-[var(--brand-soft)] border-brand text-[var(--brand-dark)]"
                      : "bg-[var(--surface-soft)] border-border hover:border-brand text-[var(--foreground)]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggleStudent(s.id)}
                    className="accent-[var(--brand)] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{s.name}</div>
                    <div className="text-[10px] text-[var(--muted-soft)] truncate">{s.parentName}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Line items ── */}
      <section className="rounded-2xl border border-border bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[var(--foreground)]">Line items</h2>
          <button type="button" onClick={addBlank}
            className="text-xs text-[var(--brand-dark)] hover:underline">
            + Add custom item
          </button>
        </div>

        {presets.length > 0 && (
          <div className="mb-4">
            <div className="text-xs text-[var(--muted)] mb-2">Quick add from presets:</div>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addPreset(p)}
                  className="px-3 py-1.5 rounded-full text-xs bg-[var(--surface-soft)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand-dark)] border border-border text-[var(--foreground)] transition"
                >
                  + {p.description}{" "}
                  <span className="text-[var(--muted)]">{p.priceLabel ?? formatRM(p.defaultPrice)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {items.length === 0 ? (
          <div className="border-2 border-dashed border-border rounded-xl p-8 text-center text-sm text-[var(--muted)]">
            Click a preset above, or add a custom item.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Description</th>
                <th className="text-left py-2 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold w-32">Price (RM)</th>
                <th className="text-left py-2 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold w-36">Display label</th>
                <th className="text-left py-2 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold w-20">Qty</th>
                <th className="text-right py-2 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold w-28">Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="py-2 pr-2">
                    <input value={it.description}
                      onChange={(e) => updateItem(i, { description: e.target.value })}
                      className={cellInputCls} />
                  </td>
                  <td className="py-2 pr-2">
                    <input type="number" step="0.01" value={it.unitPrice}
                      onChange={(e) => updateItem(i, { unitPrice: Number(e.target.value) })}
                      className={cellInputCls} />
                  </td>
                  <td className="py-2 pr-2">
                    <input value={it.unitPriceLabel}
                      onChange={(e) => updateItem(i, { unitPriceLabel: e.target.value })}
                      placeholder={formatRM(it.unitPrice)}
                      className={cellInputCls} />
                  </td>
                  <td className="py-2 pr-2">
                    <input type="number" step="0.01" min="0" value={it.quantity}
                      onChange={(e) => updateItem(i, { quantity: Number(e.target.value) })}
                      className={cellInputCls} />
                  </td>
                  <td className="py-2 pr-2 text-right font-medium text-[var(--foreground)]">
                    {formatRM(it.unitPrice * it.quantity)}
                  </td>
                  <td className="py-2 text-right">
                    <button type="button" onClick={() => removeItem(i)}
                      className="text-xs text-red-500 hover:text-red-700 transition">
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-border">
                <td colSpan={4} className="py-3 text-right text-sm font-semibold text-[var(--foreground)]">
                  Total
                </td>
                <td className="py-3 text-right text-sm font-semibold">{formatRM(total)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        )}
      </section>

      {/* ── Dates & notes ── */}
      <section className="rounded-2xl border border-border bg-[var(--surface)] p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Issue date</label>
          <DatePicker label="Issue date" name="issueDate" defaultValue={today()} required className="w-full" />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
            Due date <span className="text-[var(--muted-soft)]">(optional — triggers attention alert)</span>
          </label>
          <DatePicker label="Due date" name="dueDate" className="w-full" />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Notes (optional, shown on invoice)</label>
          <input name="notes" placeholder="e.g. December fee" className={inputCls} />
        </div>
      </section>

      {/* ── Submit ── */}
      <div className="flex items-center gap-3">
        <CreateButton
          pending={pending}
          count={selected.length}
          disabled={selected.length === 0 || items.length === 0}
        />
        <Link href="/invoices" className="text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition">
          Cancel
        </Link>
        {selected.length > 1 && (
          <span className="text-xs text-[var(--muted)]">
            One invoice will be created per selected student.
          </span>
        )}
      </div>
    </form>
  );
}
