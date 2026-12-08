"use client";

import { ConfirmSubmit } from "@/components/ConfirmDialog";

export function DeleteCategoryButton({
  id,
  name,
  action,
}: {
  id: string;
  name: string;
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <ConfirmSubmit
        message={`Delete "${name}"? Expenses already recorded keep this category name.`}
        confirmLabel="Delete"
        className="ops-button-secondary ops-button-danger"
      >
        Delete
      </ConfirmSubmit>
    </form>
  );
}
