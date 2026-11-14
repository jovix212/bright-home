"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { postGeneralAnnouncement, retryAnnouncementAction } from "@/app/actions/announcements";
import { MAX_POST_LENGTH } from "@/lib/telegram";

export function ComposeAnnouncement({ ready, destinations }: { ready: boolean; destinations: { id: string; name: string }[] }) {
  const router = useRouter();
  const [text, setText] = useState("");
  // Nothing is ticked to begin with when there is a choice, so a post never goes somewhere by accident.
  const [picked, setPicked] = useState<string[]>(destinations.length === 1 ? [destinations[0].id] : []);
  const chosen = destinations.filter(d => picked.includes(d.id));
  const toggle = (id: string) => { setPicked(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]); setConfirming(false); setMessage(""); };
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState(""), [error, setError] = useState("");
  const [pending, start] = useTransition();
  function post() {
    setError(""); setMessage("");
    start(async () => {
      const result = await postGeneralAnnouncement(text, chosen.map(d => d.id));
      setConfirming(false);
      if (!result.ok) { setError(result.error); router.refresh(); return; }
      setText(""); setMessage(result.message); router.refresh();
    });
  }
  return <section className="ops-card p-5 space-y-3">
    <h2 className="text-base font-semibold">New announcement</h2>
    {destinations.length > 1 && <fieldset className="space-y-2">
      <legend className="ops-field-label">Post to</legend>
      <div className="flex flex-wrap gap-2">{destinations.map(d => <label key={d.id} className="ops-choice">
        <input type="checkbox" checked={picked.includes(d.id)} onChange={() => toggle(d.id)} disabled={!ready || pending} />{d.name}</label>)}</div>
      <p className="ops-note">Tick one or more. Only the people in a ticked channel see the post.</p>
    </fieldset>}
    <label className="ops-label">Message
      <textarea className="ops-field min-h-32" value={text} onChange={e => { setText(e.target.value); setConfirming(false); setMessage(""); }} maxLength={MAX_POST_LENGTH} rows={5}
        placeholder="e.g. The centre is closed on 25 December. Classes resume on 26 December." disabled={!ready} />
    </label>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="ops-note">{text.length.toLocaleString("en-MY")} / {MAX_POST_LENGTH.toLocaleString("en-MY")}</span>
      {confirming ? <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm">{chosen.length > 1 ? `Post this to ${chosen.length} channels: ${chosen.map(d => d.name).join(", ")}?` : `Post this to everyone in ${destinations.length > 1 && chosen[0] ? chosen[0].name : "the channel"}?`}</span>
        <button type="button" className="ops-button-secondary" onClick={() => setConfirming(false)} disabled={pending}>Cancel</button>
        <button type="button" className="ops-button-primary" onClick={post} disabled={pending}>{pending ? "Posting…" : "Yes, post it"}</button>
      </div> : <button type="button" className="ops-button-primary" onClick={() => setConfirming(true)} disabled={!ready || !text.trim() || !chosen.length}>Post to Telegram</button>}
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
