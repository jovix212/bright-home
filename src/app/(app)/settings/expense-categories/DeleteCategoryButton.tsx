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
        message={`Delete "${name}"? This cannot be undone.`}
        confirmLabel="Delete"
        className="ops-button-secondary text-[var(--danger)]"
      >
        Delete
      </ConfirmSubmit>
    </form>
  );
}
