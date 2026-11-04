"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ContextActionForm } from "@/components/operations/ContextActionForm";
import type { ContextAction } from "@/lib/context-forms";

export function ParentLinkCreator({ studentId, hasActive, action }: { studentId: string; hasActive: boolean; action: ContextAction<{ url: string }> }) {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const router = useRouter();
  if (url) return <div className="space-y-2">
    <p className="text-sm font-medium">New link — copy it now. For privacy it is not shown again.</p>
    <div className="flex flex-wrap gap-2"><input readOnly value={url} className="ops-field flex-1 font-mono text-xs" onFocus={e => e.currentTarget.select()} aria-label="Parent document link" />
      <button type="button" className="ops-button-primary" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); } }}>{copied ? "Copied" : "Copy link"}</button></div>
    <p className="ops-note">Send it to the parent yourself (e.g. WhatsApp). Anyone holding the link can view this family’s documents until it is revoked.</p>
  </div>;
  return <ContextActionForm action={action} submit={hasActive ? "Replace with a new link" : "Create parent link"} onSuccess={r => { setUrl(r.url); router.refresh(); }}>
    {() => <input type="hidden" name="studentId" value={studentId} />}
  </ContextActionForm>;
}
