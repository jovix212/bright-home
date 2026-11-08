"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { postGeneralAnnouncement, retryAnnouncementAction } from "@/app/actions/announcements";
import { MAX_POST_LENGTH } from "@/lib/telegram";

export function ComposeAnnouncement({ ready }: { ready: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState(""), [error, setError] = useState("");
  const [pending, start] = useTransition();
  function post() {
    setError(""); setMessage("");
    start(async () => {
      const result = await postGeneralAnnouncement(text);
      setConfirming(false);
      if (!result.ok) { setError(result.error); router.refresh(); return; }
      setText(""); setMessage(result.message); router.refresh();
    });
  }
  return <section className="ops-card p-5 space-y-3">
    <h2 className="text-base font-semibold">New announcement</h2>
    <label className="ops-label">Message
      <textarea className="ops-field min-h-32" value={text} onChange={e => { setText(e.target.value); setConfirming(false); setMessage(""); }} maxLength={MAX_POST_LENGTH} rows={5}
        placeholder="e.g. The centre is closed on 25 December. Classes resume on 26 December." disabled={!ready} />
    </label>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="ops-note">{text.length.toLocaleString("en-MY")} / {MAX_POST_LENGTH.toLocaleString("en-MY")}</span>
      {confirming ? <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm">Post this to every parent in the channel?</span>
        <button type="button" className="ops-button-secondary" onClick={() => setConfirming(false)} disabled={pending}>Cancel</button>
        <button type="button" className="ops-button-primary" onClick={post} disabled={pending}>{pending ? "Posting…" : "Yes, post it"}</button>
      </div> : <button type="button" className="ops-button-primary" onClick={() => setConfirming(true)} disabled={!ready || !text.trim()}>Post to Telegram</button>}
    </div>
    {error && <p role="alert" className="ops-error">{error}</p>}
    {message && <p role="status" className="text-sm text-[var(--success)]">{message}</p>}
  </section>;
}

export function RetryAnnouncement({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return <>
    <button type="button" className="ops-link text-sm" disabled={pending} onClick={() => start(async () => {
      setError("");
      const result = await retryAnnouncementAction(id);
      if (!result.ok) setError(result.error);
      router.refresh();
    })}>{pending ? "Retrying…" : "Retry"}</button>
    {error && <span role="alert" className="ops-error">{error}</span>}
  </>;
}
