"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { ContextActionForm } from "@/components/operations/ContextActionForm";
import { FieldError } from "@/components/form/FieldError";
import type { ContextAction } from "@/lib/context-forms";

export function RemarkForm({ studentId, staff, action }: { studentId: string; staff: boolean; action: ContextAction<{ studentId: string }> }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  return <div ref={box}>
    <ContextActionForm action={action} submit="Add remark" onSuccess={() => { box.current?.querySelector("textarea")?.form?.reset(); router.refresh(); }}>
      {state => <>
        <input type="hidden" name="studentId" value={studentId} />
        <label className="ops-field-label" htmlFor="remark-body">New remark</label>
        <textarea id="remark-body" name="body" rows={3} className="ops-field" placeholder={staff ? "e.g. Parent asked for weekly progress updates" : "e.g. Needs extra practice on fractions"} />
        <FieldError error={state.status === "error" ? state.fieldErrors?.body : undefined} />
        {staff && <fieldset className="flex flex-wrap gap-4 text-sm"><legend className="sr-only">Who can read this</legend>
          <label className="flex items-center gap-2"><input type="radio" name="audience" value="TEAM" defaultChecked />Staff and the student’s teachers</label>
          <label className="flex items-center gap-2"><input type="radio" name="audience" value="STAFF" />Staff only</label>
        </fieldset>}
      </>}
    </ContextActionForm>
  </div>;
}
