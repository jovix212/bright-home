"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { createExpenseInContext, updateExpenseInContext } from "@/app/actions/expenses";
import { ExpenseForm, type ExpenseData, type ExpenseCategoryOption } from "@/app/(app)/expenses/ExpenseForm";
import { ContextEditor } from "./ContextEditor";

type Notice = { expenseId: string; created: boolean };
const ExpenseContext = createContext<{
  open: (expenseId: string | undefined, trigger: HTMLElement) => void;
  notice: Notice | null; returnTo: string;
} | null>(null);
function useExpenseEditor() {
  const context = useContext(ExpenseContext);
  if (!context) throw new Error("Expense editor requires its workspace.");
  return context;
}

export function ExpenseEditorProvider({ records, categories, canCreate = false, canEdit, returnTo, children }: {
  records: ExpenseData[]; categories: ExpenseCategoryOption[]; canCreate?: boolean; canEdit: boolean;
  returnTo: string; children: ReactNode;
}) {
  const router = useRouter(), trigger = useRef<HTMLElement | null>(null);
  const [selected, setSelected] = useState<{ expense?: ExpenseData } | null>(null);
  const [dirty, setDirty] = useState(false), [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  function open(expenseId: string | undefined, element: HTMLElement) {
    if (expenseId ? !canEdit : !canCreate) return;
    const expense = expenseId ? records.find(record => record.id === expenseId) : undefined;
    if (expenseId && !expense) return;
    trigger.current = element;
    setDirty(false); setPending(false); setNotice(null); setSelected({ expense });
  }
  const onSuccess = useCallback((result: { expenseId: string }) => {
    setNotice({ ...result, created: !selected?.expense?.id });
    setSelected(null); setDirty(false); setPending(false);
    router.refresh();
  }, [router, selected]);
  const editing = Boolean(selected?.expense?.id);
  return <ExpenseContext.Provider value={{ open, notice, returnTo }}>
    {children}
    <ContextEditor open={selected !== null} title={editing ? "Edit expense" : "Record expense"}
      description="Save here to keep your current expense view."
      dirty={dirty} pending={pending} returnFocus={trigger} layout="form" onRequestClose={() => setSelected(null)}>
      <ExpenseForm context action={editing ? updateExpenseInContext : createExpenseInContext}
        expense={selected?.expense} categories={categories} submitLabel={editing ? "Save changes" : "Record expense"}
        onSuccess={onSuccess} onDirtyChange={setDirty} onPendingChange={setPending} />
    </ContextEditor>
  </ExpenseContext.Provider>;
}

export function ExpenseEditorButton({ expenseId, className, children, ariaLabel }: {
  expenseId?: string; className?: string; children: ReactNode; ariaLabel?: string;
}) {
  const { open } = useExpenseEditor();
  return <button type="button" className={className} aria-label={ariaLabel} aria-haspopup="dialog"
    onClick={event => open(expenseId, event.currentTarget)}>{children}</button>;
}

export function ExpenseEditorNotice({ showLink = true }: { showLink?: boolean }) {
  const { notice, returnTo } = useExpenseEditor();
  if (!notice) return null;
  return <div role="status" className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
    <p>{notice.created ? "Expense recorded." : "Expense updated."}{showLink && " Your filters are unchanged."}</p>
    {showLink && <Link className="ops-link" href={`/expenses/${encodeURIComponent(notice.expenseId)}?returnTo=${encodeURIComponent(returnTo)}`}>View expense</Link>}
  </div>;
}
