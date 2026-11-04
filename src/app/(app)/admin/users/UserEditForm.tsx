"use client";

import { useActionState } from "react";
import { updateUser } from "@/app/actions/users";
import { idleState } from "@/lib/forms";
import { SubmitButton } from "@/components/form/SubmitButton";
import { FieldError } from "@/components/form/FieldError";
import { FormError } from "@/components/form/FormError";
import { FEATURES } from "@/config/features";

const inputCls =
  "w-full px-3 py-1.5 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]";

export function UserEditForm({
  user,
}: {
  user: { id: string; name: string; role: string; active: boolean };
}) {
  const [state, formAction] = useActionState(updateUser, idleState);
  const errors = state.status === "error" ? state.fieldErrors ?? {} : {};

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={user.id} />
      <FormError message={state.status === "error" ? state.message : undefined} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-[var(--muted)] mb-1">Name</label>
          <input name="name" defaultValue={user.name} required className={inputCls} />
          <FieldError error={errors.name} />
        </div>
        <div>
          <label className="block text-xs text-[var(--muted)] mb-1">Role</label>
          <select name="role" defaultValue={user.role} className={inputCls}>
            <option value="OWNER">Super Admin</option>
            <option value="STAFF">Staff</option>
            {!FEATURES.teachers && <option value="TEACHER">Teacher</option>}
          </select>
          <FieldError error={errors.role} />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-[var(--muted)] mb-1">
            New Password <span className="text-[var(--muted-soft)]">(leave blank to keep)</span>
          </label>
          <input name="password" type="password" placeholder="••••••" className={inputCls} />
          <FieldError error={errors.password} />
        </div>
        <div>
          <label className="block text-xs text-[var(--muted)] mb-1">Status</label>
          <select name="active" defaultValue={String(user.active)} className={inputCls}>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
          <FieldError error={errors.active} />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <SubmitButton
          pendingLabel="Saving…"
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition disabled:opacity-60 disabled:cursor-not-allowed"
        >
          Save changes
        </SubmitButton>
      </div>
    </form>
  );
}
