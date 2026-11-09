"use client";

import { submitKeepingInput, useSavedAction } from "@/components/form/useSavedAction";
import { updateUser } from "@/app/actions/users";
import { SubmitButton } from "@/components/form/SubmitButton";
import { FieldError } from "@/components/form/FieldError";
import { FormError } from "@/components/form/FormError";
import { FEATURES } from "@/config/features";

const inputCls =
  "ops-field";

export function UserEditForm({
  user,
  self = false,
}: {
  user: { id: string; name: string; role: string; active: boolean };
  /** Your own account: role and status are fixed, so you can't lock yourself out. */
  self?: boolean;
}) {
  const [state, formAction, pending] = useSavedAction(updateUser);
  const errors = state.status === "error" ? state.fieldErrors ?? {} : {};

  return (
    <form key={state.saves} action={formAction} onSubmit={submitKeepingInput(formAction, pending)} className="space-y-3">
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
          {self && <input type="hidden" name="role" value={user.role} />}
          <select name={self ? undefined : "role"} defaultValue={user.role} disabled={self} className={inputCls}>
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
          {self && <input type="hidden" name="active" value={String(user.active)} />}
          <select name={self ? undefined : "active"} defaultValue={String(user.active)} disabled={self} className={inputCls}>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
          <FieldError error={errors.active} />
          {self && <p className="text-xs text-[var(--muted)] mt-1">This is your account: another owner changes its role or status.</p>}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <SubmitButton
          pending={pending}
          pendingLabel="Saving…"
          className="ops-button-primary"
        >
          Save changes
        </SubmitButton>
      </div>
    </form>
  );
}
