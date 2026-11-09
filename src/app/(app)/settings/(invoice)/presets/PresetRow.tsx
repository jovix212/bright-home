"use client";

import { submitKeepingInput } from "@/components/form/useSavedAction";
import { useActionState } from "react";
import { updatePreset, deletePreset } from "@/app/actions/presets";
import { idleState } from "@/lib/forms";
import { FieldError } from "@/components/form/FieldError";
import { formatRM } from "@/lib/format";
import { ConfirmSubmit } from "@/components/ConfirmDialog";

export function PresetRow({
  id,
  description,
  defaultPrice,
  priceLabel,
  active,
}: {
  id: string;
  description: string;
  defaultPrice: number;
  priceLabel: string | null;
  active: boolean;
}) {
  const [state, formAction, pending] = useActionState(updatePreset, idleState);
  const errors = state.status === "error" ? state.fieldErrors ?? {} : {};

  return (
    <tr className="border-t border-border hover:bg-[var(--surface-soft)] transition-colors">
      <td className="px-5 py-2.5">
        <form action={formAction} onSubmit={submitKeepingInput(formAction, pending)} id={`u-${id}`} className="contents">
          <input type="hidden" name="id" value={id} />
          <input
            name="description"
            defaultValue={description}
            className="ops-field"
          />
          <FieldError error={errors.description} />
        </form>
      </td>
      <td className="px-5 py-2.5">
        <input
          form={`u-${id}`}
          name="defaultPrice"
          type="number"
          step="0.01"
          defaultValue={defaultPrice}
          className="ops-field w-28"
        />
        <FieldError error={errors.defaultPrice} />
      </td>
      <td className="px-5 py-2.5">
        <input
          form={`u-${id}`}
          name="priceLabel"
          defaultValue={priceLabel ?? ""}
          placeholder={formatRM(defaultPrice)}
          className="ops-field w-36"
        />
        <FieldError error={errors.priceLabel} />
      </td>
      <td className="px-5 py-2.5">
        <input
          form={`u-${id}`}
          name="active"
          type="checkbox"
          defaultChecked={active}
          className="accent-[var(--brand)] h-4 w-4 rounded"
        />
      </td>
      <td className="px-5 py-2.5 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-2">
          <button
            form={`u-${id}`}
            type="submit"
            className="ops-button-secondary"
          >
            Save
          </button>
          <form action={deletePreset} className="inline">
            <input type="hidden" name="id" value={id} />
            <ConfirmSubmit message={`Delete the "${description}" charge? Invoices that already use it keep their lines.`} confirmLabel="Delete" className="ops-button-secondary ops-button-danger">
              Delete
            </ConfirmSubmit>
          </form>
        </div>
      </td>
    </tr>
  );
}
