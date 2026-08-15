"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { ActionState, idleState } from "@/lib/forms";
import { FormError } from "@/components/form/FormError";
import { ConfirmSubmit } from "@/components/ConfirmDialog";
import type { deleteOutreach } from "@/app/actions/outreach";

function DeleteButtonInner() {
  const { pending } = useFormStatus();
  return (
    <ConfirmSubmit
      message="Delete this outreach record? This cannot be undone."
      confirmLabel="Delete"
      className="px-3 py-2 rounded-lg text-sm transition disabled:opacity-60 disabled:cursor-not-allowed"
      style={{
        color: "var(--danger)",
        border: "1px solid rgba(239,68,68,0.3)",
        background: "rgba(239,68,68,0.06)",
      }}
    >
      {pending ? "Deleting…" : "Delete"}
    </ConfirmSubmit>
  );
}

export function DeleteOutreachButton({
  id,
  action,
}: {
  id: string;
  action: typeof deleteOutreach;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(action, idleState);

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <FormError message={state.status === "error" ? state.message : undefined} />
      <DeleteButtonInner />
    </form>
  );
}
