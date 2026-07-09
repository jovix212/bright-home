"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ActionState, idleState } from "@/lib/forms";
import { SubmitButton } from "@/components/form/SubmitButton";
import { FieldError } from "@/components/form/FieldError";
import { FormError } from "@/components/form/FormError";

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
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
  initial?: Initial;
  showActive?: boolean;
}) {
  const [state, formAction] = useActionState(action, idleState);
  const errors = state.status === "error" ? state.fieldErrors ?? {} : {};

  return (
    <form
      action={formAction}
      className="rounded-2xl border border-border bg-[var(--surface)] p-6 space-y-4"
    >
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <FormError message={state.status === "error" ? state.message : undefined} />
      <Field label="Student name" name="name" required defaultValue={initial?.name} error={errors.name} />
      <Field label="Parent name" name="parentName" required defaultValue={initial?.parentName} error={errors.parentName} />
      <Field label="Parent phone" name="parentPhone" required defaultValue={initial?.parentPhone} error={errors.parentPhone} />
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
        <SubmitButton>{submitLabel}</SubmitButton>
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
  error,
}: {
  label: string;
  name: string;
  required?: boolean;
  type?: string;
  defaultValue?: string | null;
  error?: string;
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
      <FieldError error={error} />
    </div>
  );
}
