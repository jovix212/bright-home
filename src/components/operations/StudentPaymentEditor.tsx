"use client";

import Link from "next/link";
import { useRef, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ContextEditor } from "./ContextEditor";
import { StudentPaymentForm } from "./StudentPaymentForm";
import type { StudentPaymentResult } from "@/app/actions/student-accounts";

export type StudentPaymentContext = {
  studentId: string; studentName: string; date: string; highlightInvoiceId?: string;
  invoices: { id: string; number: number; month: string | null; issueDate: string; due: number }[];
  teachers: { id: string; name: string }[];
  credits: { id: string; label: string; credit: number }[];
};

export function StudentPaymentEditor({ context, autoOpen = false }: { context: StudentPaymentContext; autoOpen?: boolean }) {
  const [open, setOpen] = useState(false), [dirty, setDirty] = useState(false), [pending, setPending] = useState(false);
  const [requestKey, setRequestKey] = useState("");
  const [result, setResult] = useState<StudentPaymentResult | null>(null);
  const [initialMode, setInitialMode] = useState<"new" | "credit">("new");
  const trigger = useRef<HTMLElement>(null), router = useRouter();
  const resultHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (result) resultHeading.current?.focus(); }, [result]);
  const recordButton = useRef<HTMLButtonElement>(null), opened = useRef(false);
  // Opened from "Record a payment": go straight to the form once.
  useEffect(() => { if (autoOpen && !opened.current && recordButton.current) { opened.current = true; startDraft(recordButton.current, "new"); } });
  function startDraft(element: HTMLElement, mode: "new" | "credit") {
    trigger.current = element;
    // One key for a deliberate draft; errors and rerenders keep this key.
    setRequestKey(crypto.randomUUID()); setInitialMode(mode);
    setResult(null); setDirty(false); setOpen(true);
  }
  return <>
    <div className="flex flex-wrap items-center gap-3">
      <button ref={recordButton} type="button" className="ops-button-primary" onClick={event => startDraft(event.currentTarget, "new")}>Record payment</button>
      {context.credits.length > 0 && <button type="button" className="ops-link text-sm" onClick={event => startDraft(event.currentTarget, "credit")}>Apply existing credit</button>}
    </div>
    <ContextEditor open={open} title={`Payment · ${context.studentName}`} description="Enter what the parent paid and choose which invoices it pays. A receipt is created when you save."
      dirty={dirty} pending={pending} returnFocus={trigger} layout={result ? "scroll" : "form"} onRequestClose={() => setOpen(false)}>
      {result ? <div className="space-y-4"><h3 ref={resultHeading} tabIndex={-1} className="font-semibold outline-none">{"paymentId" in result ? "Payment recorded" : "Existing credit applied"}</h3>
        <p role="status" className="text-sm">{"paymentId" in result ? "The account balance has been refreshed." : "No new cash payment or receipt was created. The account balance has been refreshed."}</p>
        <div className="flex flex-wrap items-center gap-3">{"paymentId" in result && <Link className="ops-link" target="_blank" rel="noopener noreferrer" href={`/payments/${result.paymentId}`}>View payment receipt (new tab)</Link>}
          <button type="button" className="ops-button-secondary" onClick={() => setOpen(false)}>Done</button></div>
      </div> : <StudentPaymentForm {...context} initialMode={initialMode} requestKey={requestKey} pending={pending} onPendingChange={setPending} onDirtyChange={setDirty}
        onSuccess={value => { setResult(value); setDirty(false); router.refresh(); }} />}
    </ContextEditor>
  </>;
}
