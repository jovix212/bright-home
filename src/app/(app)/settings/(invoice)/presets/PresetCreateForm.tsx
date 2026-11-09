"use client";

import { submitKeepingInput, useSavedAction } from "@/components/form/useSavedAction";
import { createPreset } from "@/app/actions/presets";
import { SubmitButton } from "@/components/form/SubmitButton";
import { FieldError } from "@/components/form/FieldError";
import { FormError } from "@/components/form/FormError";

export function PresetCreateForm() {
  const [state, formAction, pending] = useSavedAction(createPreset);
  const errors = state.status === "error" ? state.fieldErrors ?? {} : {};

  return (
    <form
      key={state.saves}
      action={formAction} onSubmit={submitKeepingInput(formAction, pending)}
      className="grid grid-cols-1 sm:grid-cols-[1fr_140px_160px_auto] gap-3 sm:items-end rounded-2xl border border-border bg-[var(--surface)] p-5"
    >
      <div>
        <FormError message={state.status === "error" ? state.message : undefined} />
        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Description</label>
        <input
          name="description"
          required
          placeholder="e.g. Workbook fee"
          className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand
                     focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
        />
        <FieldError error={errors.description} />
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
        <FieldError error={errors.defaultPrice} />
      </div>
      <div>
        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Price label (display)</label>
        <input
          name="priceLabel"
          placeholder="e.g. RM650/12"
          className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand
                     focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
        />
        <FieldError error={errors.priceLabel} />
      </div>
      <SubmitButton pending={pending}>+ Add preset</SubmitButton>
    </form>
  );
}
