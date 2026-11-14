"use client";

import { myMonth } from "@/lib/malaysia-date";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveTelegramSettings, checkTelegramConnection } from "@/app/actions/announcements";
import { renderMonthlyMessage, MAX_TEMPLATE_LENGTH } from "@/lib/telegram";

type Values = { channel: string; inviteLink: string; autoMonthly: boolean; template: string };

export function TelegramSettingsForm({ initial, hasToken, centre, parentsLink, defaultTemplate }: {
  initial: Values; hasToken: boolean; centre: string; parentsLink: string; defaultTemplate: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(""), [error, setError] = useState("");
  const [check, setCheck] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, startSave] = useTransition();
  const [checking, startCheck] = useTransition();
  const set = <K extends keyof Values>(key: K, value: Values[K]) => { setValues(v => ({ ...v, [key]: value })); setSaved(""); };
  const thisMonth = myMonth();
  const preview = renderMonthlyMessage(values.template, { centre, month: thisMonth, link: parentsLink });

  function save(event: React.FormEvent) {
    event.preventDefault();
    setError(""); setSaved("");
    startSave(async () => {
      const result = await saveTelegramSettings(values);
      if (!result.ok) { setError(result.error); return; }
      setSaved(result.message); router.refresh();
    });
  }
  function test() {
    setCheck(null);
    startCheck(async () => {
      const result = await checkTelegramConnection(values.channel);
      setCheck(result.ok ? { ok: true, text: `Ready. The bot can post in “${result.title}”.` } : { ok: false, text: result.error });
    });
  }

  return <form method="post" onSubmit={save} className="space-y-5">
    <section className="ops-card p-6">
      <div className="ops-form-section">
        <div className="ops-form-section-head"><h3>Channel</h3><p className="ops-note">Where announcements are posted, and the link parents use to join.</p></div>
        <div className="min-w-0 space-y-4">
          <div className="ops-form-grid">
            <label className="ops-label">Channel<input className="ops-field" value={values.channel} onChange={e => set("channel", e.target.value)} placeholder="@yourcentre or -100…" maxLength={80} autoComplete="off" spellCheck={false} /></label>
            <label className="ops-label">Invite link for parents<input className="ops-field" value={values.inviteLink} onChange={e => set("inviteLink", e.target.value)} placeholder="https://t.me/+…" maxLength={90} autoComplete="off" spellCheck={false} /></label>
          </div>
          <p className="ops-note">This is the main channel: monthly invoice posts go here. The invite link appears on the parents page so families can join. A public @channel works without one. To use one topic inside a group, paste the topic&apos;s link.</p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="ops-button-secondary" onClick={test} disabled={checking || !hasToken || !values.channel.trim()}>{checking ? "Checking…" : "Check connection"}</button>
            {!hasToken && <span className="ops-note">Available once the bot token is on the server.</span>}
            {check && <span role="status" className={check.ok ? "text-sm text-[var(--success)]" : "ops-error"}>{check.text}</span>}
          </div>
        </div>
      </div>
    </section>

    <section className="ops-card p-6">
      <div className="ops-form-section">
        <div className="ops-form-section-head"><h3>Monthly invoices</h3><p className="ops-note">One post a month, when the last student&apos;s invoice is issued. Staff can also announce from Monthly billing.</p></div>
        <div className="min-w-0 space-y-4">
          <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm">
            <input type="checkbox" checked={values.autoMonthly} onChange={e => set("autoMonthly", e.target.checked)} className="mt-1" />
            <span><span className="font-medium">Tell parents automatically when a month&apos;s invoices are ready</span>
              <span className="block text-xs text-[var(--muted)] mt-1">Posts once per month. If some students are left out on purpose, use Announce now on Monthly billing.</span></span>
          </label>
          <label className="ops-label">Message
            <textarea className="ops-field min-h-28" value={values.template} onChange={e => set("template", e.target.value)} placeholder={defaultTemplate} maxLength={MAX_TEMPLATE_LENGTH} rows={4} />
          </label>
          <p className="ops-note">Leave blank to use the wording shown. You can use <code>{"{centre}"}</code>, <code>{"{month}"}</code> and <code>{"{link}"}</code> (the parents page). Never add names or amounts: everyone in the channel sees every post.</p>
          <div className="rounded-lg border border-border bg-[var(--surface-soft)] p-4">
            <p className="ops-field-label mb-1">Preview</p>
            <p className="text-sm whitespace-pre-wrap break-words">{preview}</p>
          </div>
        </div>
      </div>
    </section>

    {error && <p role="alert" className="ops-error">{error}</p>}
    {saved && <p role="status" className="text-sm text-[var(--success)]">{saved}</p>}
    <button type="submit" className="ops-button-primary" disabled={saving}>{saving ? "Saving…" : "Save Telegram settings"}</button>
  </form>;
}
