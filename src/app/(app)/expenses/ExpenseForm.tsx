"use client";

import { myDay } from "@/lib/malaysia-date";
import { startTransition, useActionState, useEffect, useId, useRef, type ReactNode } from "react";
import { DatePicker } from "@/components/form/DatePicker";
import { type ActionState, idleState } from "@/lib/forms";
import type { ContextAction, ContextMutationState } from "@/lib/context-forms";
import { ContextActionForm } from "@/components/operations/ContextActionForm";
import { FieldError } from "@/components/form/FieldError";
import { FormError } from "@/components/form/FormError";

export type ExpenseCategoryOption = { id: string; name: string };
export type ExpenseData = {
  id?: string; date?: Date | string; category?: string; vendor?: string;
  description?: string | null; amount?: number; paymentMethod?: string | null;
  receiptUrl?: string | null; notes?: string | null; isOneTime?: boolean;
};
type Saved = { expenseId: string };
type BaseProps = { categories: ExpenseCategoryOption[]; expense?: ExpenseData; submitLabel?: string; returnTo?: string };
type Props = BaseProps & (
  { context?: false; action: (prev: ActionState, formData: FormData) => Promise<ActionState> }
  | { context: true; action: ContextAction<Saved>; onSuccess: (result: Saved) => void;
      onPendingChange: (pending: boolean) => void; onDirtyChange: (dirty: boolean) => void }
);

export function ExpenseForm(props: Props) {
  if (props.context) return <ContextActionForm action={props.action} submit={props.submitLabel ?? "Save"} editorLayout
    onSuccess={props.onSuccess} onPendingChange={props.onPendingChange} onDirtyChange={props.onDirtyChange}>
    {state => <ExpenseFields categories={props.categories} expense={props.expense} errors={fieldErrors(state)} />}
  </ContextActionForm>;
  return <DirectExpenseForm {...props} />;
}

function fieldErrors(state: ActionState | ContextMutationState<Saved>) {
  return state.status === "error" ? state.fieldErrors ?? {} : {};
}

function DirectExpenseForm({ action, categories, expense, submitLabel = "Save", returnTo }: BaseProps & {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [state, dispatch, pending] = useActionState(action, idleState);
  return <form className="space-y-5" action={dispatch} onSubmit={event => {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  }}>
    {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
    <FormError message={state.status === "error" ? state.message : undefined} />
    <fieldset disabled={pending} className="min-w-0 space-y-5">
      <ExpenseFields categories={categories} expense={expense} errors={fieldErrors(state)} />
    </fieldset>
    <div className="pt-2"><button type="submit" disabled={pending} className="px-5 py-2.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition disabled:opacity-60 disabled:cursor-not-allowed">{pending ? "Saving…" : submitLabel}</button></div>
  </form>;
}

const fieldClass = "w-full px-3 py-2 text-sm rounded-lg border border-border-strong focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]";
const methods = ["Cash", "Bank Transfer", "Credit Card", "Debit Card", "E-wallet", "Cheque"];
type FieldAttributes = { id: string; "aria-invalid": true | undefined; "aria-describedby": string | undefined };
function ExpenseField({ name, label, prefix, errors, children }: {
  name: string; label: ReactNode; prefix: string; errors: Record<string, string>;
  children: (attributes: FieldAttributes) => ReactNode;
}) {
  const id = `${prefix}-${name}`, errorId = `${id}-error`, error = errors[name];
  return <div>
    <label htmlFor={id} className="block text-xs font-medium text-[var(--muted)] mb-1">{label}</label>
    {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? errorId : undefined })}
    {error && <div id={errorId}><FieldError error={error} /></div>}
  </div>;
}

/** The one field body shared by direct routes and the contextual editor. */
function ExpenseFields({ categories, expense, errors }: { categories: ExpenseCategoryOption[]; expense?: ExpenseData; errors: Record<string, string> }) {
  const prefix = useId(), fields = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!Object.keys(errors).length) return;
    const invalid = fields.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-expense-invalid="true"]');
    const control = invalid?.matches("input, select, textarea") ? invalid : invalid?.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea');
    control?.focus();
  }, [errors]);
  const dateValue = expense?.date ? typeof expense.date === "string" ? new Date(expense.date) : expense.date : new Date();
  const date = myDay(dateValue);
  const shared = { prefix, errors };
  return <div ref={fields} className="space-y-5">
    {expense?.id && <input type="hidden" name="id" value={expense.id} />}
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div role="group" aria-labelledby={`${prefix}-date-label`} data-expense-invalid={errors.date ? true : undefined} aria-describedby={errors.date ? `${prefix}-date-error` : undefined}>
        <p id={`${prefix}-date-label`} className="block text-xs font-medium text-[var(--muted)] mb-1">Date</p>
        <DatePicker label="Date" name="date" required defaultValue={date} className="w-full" />
        {errors.date && <div id={`${prefix}-date-error`}><FieldError error={errors.date} /></div>}
      </div>
      <ExpenseField {...shared} name="amount" label="Amount (RM)">{attributes => <input {...attributes} name="amount" type="number" step="0.01" min="0" required defaultValue={expense?.amount ?? ""} placeholder="0.00" className={fieldClass} />}</ExpenseField>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <ExpenseField {...shared} name="category" label="Category">{attributes => <select {...attributes} name="category" required defaultValue={expense?.category ?? ""} className={fieldClass}>
        <option value="">Select category…</option>
        {expense?.category && !categories.some(category => category.name === expense.category) && <option value={expense.category}>{expense.category} (saved)</option>}
        {categories.map(category => <option key={category.id} value={category.name}>{category.name}</option>)}
      </select>}</ExpenseField>
      <ExpenseField {...shared} name="vendor" label="Paid to">{attributes => <input {...attributes} name="vendor" required defaultValue={expense?.vendor ?? ""} placeholder="e.g. Tesco, TNB" className={fieldClass} />}</ExpenseField>
    </div>
    <ExpenseField {...shared} name="description" label="Description">{attributes => <input {...attributes} name="description" defaultValue={expense?.description ?? ""} placeholder="Brief description (optional)" className={fieldClass} />}</ExpenseField>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <ExpenseField {...shared} name="paymentMethod" label="Payment method">{attributes => <select {...attributes} name="paymentMethod" defaultValue={expense?.paymentMethod ?? ""} className={fieldClass}>
        <option value="">— select —</option>
        {expense?.paymentMethod && !methods.includes(expense.paymentMethod) && <option value={expense.paymentMethod}>{expense.paymentMethod} (saved)</option>}
        {methods.map(method => <option key={method} value={method}>{method}</option>)}
      </select>}</ExpenseField>
      <ExpenseField {...shared} name="receiptUrl" label={<>Receipt link <span className="text-[var(--muted-soft)]">(optional)</span></>}>{attributes => <input {...attributes} name="receiptUrl" type="url" defaultValue={expense?.receiptUrl ?? ""} placeholder="https://…" className={fieldClass} />}</ExpenseField>
    </div>
    <ExpenseField {...shared} name="notes" label={<>Notes <span className="text-[var(--muted-soft)]">(optional)</span></>}>{attributes => <textarea {...attributes} name="notes" rows={2} defaultValue={expense?.notes ?? ""} placeholder="Any additional notes…" className={`${fieldClass} resize-none`} />}</ExpenseField>
    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" name="isOneTime" value="true" defaultChecked={expense?.isOneTime ?? false} className="accent-[var(--brand)]" /><span className="text-sm text-[var(--foreground)]">One-time expense <span className="text-[var(--muted)] text-xs">(leave unticked for a regular bill such as rent; it is not recorded again automatically — open it and choose “Record this month’s bill”)</span></span></label>
  </div>;
}
