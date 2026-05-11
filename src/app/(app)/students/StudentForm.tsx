import Link from "next/link";

interface Initial {
  id?: string;
  name?: string;
  parentName?: string;
  parentPhone?: string;
  parentEmail?: string | null;
  notes?: string | null;
  active?: boolean;
}

export function StudentForm({
  action,
  submitLabel,
  initial,
  showActive,
}: {
  action: (formData: FormData) => Promise<void>;
  submitLabel: string;
  initial?: Initial;
  showActive?: boolean;
}) {
  return (
    <form
      action={action}
      className="rounded-2xl border border-border bg-[var(--surface)] p-6 space-y-4"
    >
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <Field label="Student name" name="name" required defaultValue={initial?.name} />
      <Field label="Parent name" name="parentName" required defaultValue={initial?.parentName} />
      <Field label="Parent phone" name="parentPhone" required defaultValue={initial?.parentPhone} />
      <Field
        label="Parent email (optional)"
        name="parentEmail"
        type="email"
        defaultValue={initial?.parentEmail ?? ""}
      />
      <div>
        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
          Notes (optional)
        </label>
        <textarea
          name="notes"
          defaultValue={initial?.notes ?? ""}
          rows={3}
          className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
        />
      </div>
      {showActive && (
        <label className="flex items-center gap-2.5 text-sm cursor-pointer">
          <input
            type="checkbox"
            name="active"
            defaultChecked={initial?.active}
            className="accent-[var(--brand)] h-4 w-4 rounded"
          />
          <span className="text-[var(--foreground)]">Active</span>
        </label>
      )}
      <div className="flex items-center gap-2 pt-2">
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition"
        >
          {submitLabel}
        </button>
        <Link
          href="/students"
          className="px-4 py-2 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  required,
  type = "text",
  defaultValue,
}: {
  label: string;
  name: string;
  required?: boolean;
  type?: string;
  defaultValue?: string | null;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">{label}</label>
      <input
        type={type}
        name={name}
        required={required}
        defaultValue={defaultValue ?? ""}
        className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
      />
    </div>
  );
}
