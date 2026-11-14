"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addTelegramChannel, removeTelegramChannel, checkTelegramConnection } from "@/app/actions/announcements";

type Channel = { id: string; name: string; target: string; inviteLink: string };
const EMPTY = { name: "", channel: "", inviteLink: "" };

/** Extra places to post besides the main channel: other channels, or topics inside one group. */
export function TelegramChannels({ channels, hasToken }: { channels: Channel[]; hasToken: boolean }) {
  const router = useRouter();
  const [values, setValues] = useState(EMPTY);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [checks, setChecks] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [confirm, setConfirm] = useState("");
  const [pending, start] = useTransition();
  const set = (key: keyof typeof EMPTY, value: string) => { setValues(v => ({ ...v, [key]: value })); setNote(null); };

  function add(event: React.FormEvent) {
    event.preventDefault();
    start(async () => {
      const result = await addTelegramChannel(values);
      setNote(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error });
      if (result.ok) { setValues(EMPTY); router.refresh(); }
    });
  }
  const check = (key: string, target: string) => start(async () => {
    const result = await checkTelegramConnection(target);
    setChecks(c => ({ ...c, [key]: result.ok ? { ok: true, text: `Ready. The bot can post in “${result.title}”.` } : { ok: false, text: result.error } }));
  });
  const remove = (id: string) => start(async () => {
    const result = await removeTelegramChannel(id);
    setConfirm("");
    setNote(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error });
    router.refresh();
  });

  return <section className="ops-card p-6">
    <div className="ops-form-section">
      <div className="ops-form-section-head"><h3>More channels and topics</h3><p className="ops-note">Optional. Add a channel or a group topic for each kind of news, then choose where each announcement goes.</p></div>
      <div className="min-w-0 space-y-4">
        {channels.length === 0 ? <p className="ops-note">None yet. Every announcement goes to the main channel.</p> : <ul className="divide-y divide-border rounded-lg border border-border">
          {channels.map(c => <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-3">
            <div className="min-w-0"><p className="text-sm font-medium">{c.name}</p><p className="ops-note break-all">{c.target}{c.inviteLink ? ` · ${c.inviteLink}` : ""}</p>
              {checks[c.id] && <p role="status" className={`mt-1 text-sm ${checks[c.id].ok ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{checks[c.id].text}</p>}</div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="ops-link text-sm" disabled={pending || !hasToken} onClick={() => check(c.id, c.target)}>Check</button>
              {confirm === c.id ? <><span className="text-sm">Remove “{c.name}”?</span>
                <button type="button" className="ops-link text-sm" disabled={pending} onClick={() => setConfirm("")}>Keep</button>
                <button type="button" className="ops-button-secondary ops-button-danger" disabled={pending} onClick={() => remove(c.id)}>Remove</button></>
                : <button type="button" className="ops-link text-sm" disabled={pending} onClick={() => setConfirm(c.id)}>Remove</button>}
            </div>
          </li>)}
        </ul>}
        <form method="post" onSubmit={add} className="space-y-3">
          <div className="ops-form-grid">
            <label className="ops-label">Name staff will see<input className="ops-field" value={values.name} onChange={e => set("name", e.target.value)} placeholder="e.g. Exam news" maxLength={40} required autoComplete="off" /></label>
            <label className="ops-label">Channel or topic link<input className="ops-field" value={values.channel} onChange={e => set("channel", e.target.value)} placeholder="@name, -100…, or https://t.me/c/…/5" maxLength={80} required autoComplete="off" spellCheck={false} /></label>
            <label className="ops-label">Invite link for parents (optional)<input className="ops-field" value={values.inviteLink} onChange={e => set("inviteLink", e.target.value)} placeholder="https://t.me/+…" maxLength={90} autoComplete="off" spellCheck={false} /></label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="ops-button-secondary" disabled={pending}>{pending ? "Working…" : "Add channel"}</button>
            <button type="button" className="ops-link text-sm" disabled={pending || !hasToken || !values.channel.trim()} onClick={() => check("new", values.channel)}>Check connection first</button>
            {checks.new && <span role="status" className={`text-sm ${checks.new.ok ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{checks.new.text}</span>}
          </div>
        </form>
        {note && <p role={note.ok ? "status" : "alert"} className={note.ok ? "text-sm text-[var(--success)]" : "ops-error"}>{note.text}</p>}
      </div>
    </div>
  </section>;
}
