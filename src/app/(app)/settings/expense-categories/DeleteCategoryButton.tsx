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
        className="text-xs text-red-500 hover:text-red-700 transition"
      >
        Delete
      </ConfirmSubmit>
    </form>
  );
}
