"use client";
import { submitKeepingInput } from "@/components/form/useSavedAction";
import { DatePicker } from "@/components/form/DatePicker";

import Link from "next/link";
import { useActionState } from "react";
import { OUTREACH_STATUSES, outreachStatusLabel } from "@/lib/outreach";
import { ActionState, idleState } from "@/lib/forms";
import { SubmitButton } from "@/components/form/SubmitButton";
import { FieldError } from "@/components/form/FieldError";
import { FormError } from "@/components/form/FormError";

interface InitialOutreach {
  id?: string;
  businessName?: string;
  contactName?: string;
  phone?: string;
  email?: string;
  website?: string;
  date?: string;
  sector?: string;
  source?: string;
  status?: string;
  remarks?: string;
}

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function OutreachForm({
  action,
  sectors,
  contactMethods,
  initial,
  submitLabel = "Add outreach",
}: {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  sectors: string[];
  contactMethods: string[];
  initial?: InitialOutreach;
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const errors = state.status === "error" ? state.fieldErrors ?? {} : {};
  const inputClass =
    "w-full px-3 py-2 rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] focus:ring-2 focus:ring-[var(--brand)] outline-none text-sm text-[var(--foreground)] transition";
  const selectClass =
    "w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] outline-none text-sm text-[var(--foreground)] transition";

  const sectorOptions =
    initial?.sector && !sectors.includes(initial.sector)
      ? [initial.sector, ...sectors]
      : sectors;
  const sourceOptions =
    initial?.source && !contactMethods.includes(initial.source)
      ? [initial.source, ...contactMethods]
      : contactMethods;

  return (
    <form action={formAction} onSubmit={submitKeepingInput(formAction, pending)} className="rounded-2xl border border-border bg-[var(--surface)] p-5 space-y-4">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <FormError message={state.status === "error" ? state.message : undefined} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Business Name</label>
          <input
            name="businessName"
            required
            defaultValue={initial?.businessName ?? ""}
            placeholder="Company or prospect name"
            className={inputClass}
          />
          <FieldError error={errors.businessName} />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Date</label>
          <DatePicker label="Date" name="date" required defaultValue={initial?.date ?? today()} className="w-full" />
          <FieldError error={errors.date} />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Contact Person (optional)</label>
        <input
          name="contactName"
          defaultValue={initial?.contactName ?? ""}
          placeholder="Person you spoke to"
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Phone (optional)</label>
          <input
            name="phone"
            defaultValue={initial?.phone ?? ""}
            placeholder="011-1100 0000"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Email (optional)</label>
          <input
            type="email"
            name="email"
            defaultValue={initial?.email ?? ""}
            placeholder="contact@example.com"
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Source</label>
          <select name="source" required defaultValue={initial?.source ?? ""} className={selectClass}>
            <option value="">Select a source…</option>
            {sourceOptions.map((method) => (
              <option key={method} value={method}>{method}</option>
            ))}
          </select>
          <FieldError error={errors.source} />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Sector</label>
          <select name="sector" required defaultValue={initial?.sector ?? ""} className={selectClass}>
            <option value="">Select a sector…</option>
            {sectorOptions.map((sector) => (
              <option key={sector} value={sector}>{sector}</option>
            ))}
          </select>
          <FieldError error={errors.sector} />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Status</label>
        <select name="status" required defaultValue={initial?.status ?? "TEXTED"} className={selectClass}>
          {OUTREACH_STATUSES.map((status) => (
            <option key={status} value={status}>{outreachStatusLabel(status)}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Website / Links (optional)</label>
        <textarea
          name="website"
          defaultValue={initial?.website ?? ""}
          rows={2}
          placeholder={"https://example.com\nhttps://instagram.com/example"}
          className={inputClass}
        />
        <p className="mt-1 text-[11px] text-[var(--muted-soft)]">One URL per line.</p>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Remarks (optional)</label>
        <textarea
          name="remarks"
          defaultValue={initial?.remarks ?? ""}
          rows={2}
          placeholder="Notes about this prospect…"
          className={inputClass}
        />
      </div>

      <div className="flex items-center gap-2 pt-1">
        <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
        <Link href="/outreach" className="px-4 py-2 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition">
          Cancel
        </Link>
      </div>
    </form>
  );
}
