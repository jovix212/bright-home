"use client";

import { useActionState } from "react";
import { updatePreset, deletePreset } from "@/app/actions/presets";
import { idleState } from "@/lib/forms";
import { FieldError } from "@/components/form/FieldError";
import { formatRM } from "@/lib/format";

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
  const [state, formAction] = useActionState(updatePreset, idleState);
  const errors = state.status === "error" ? state.fieldErrors ?? {} : {};

  return (
    <tr className="border-t border-border hover:bg-[var(--surface-soft)] transition-colors">
      <td className="px-5 py-2.5">
        <form action={formAction} id={`u-${id}`} className="contents">
          <input type="hidden" name="id" value={id} />
          <input
            name="description"
            defaultValue={description}
            className="w-full px-2.5 py-1.5 rounded-lg border border-border focus:border-brand
                       focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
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
          className="w-28 px-2.5 py-1.5 rounded-lg border border-border focus:border-brand
                     focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
        />
        <FieldError error={errors.defaultPrice} />
      </td>
      <td className="px-5 py-2.5">
        <input
          form={`u-${id}`}
          name="priceLabel"
          defaultValue={priceLabel ?? ""}
          placeholder={formatRM(defaultPrice)}
          className="w-36 px-2.5 py-1.5 rounded-lg border border-border focus:border-brand
                     focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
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
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition disabled:opacity-60 disabled:cursor-not-allowed"
          >
            Save
          </button>
          <form action={deletePreset} className="inline">
            <input type="hidden" name="id" value={id} />
            <button className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 border border-red-200 hover:bg-red-50 transition">
              Delete
            </button>
          </form>
        </div>
      </td>
    </tr>
  );
}
