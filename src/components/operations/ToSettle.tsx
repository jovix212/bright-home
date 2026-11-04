import Link from "next/link";
import type { ReactNode } from "react";
import type { SettleClear, SettleItem } from "@/lib/to-settle";

/** The month's two stages as one band: each half has a figure, a bar and a way in. */
export function MonthCycle({ label, stages }: { label: string; stages: {
  title: string; link?: { href: string; text: string }; figure: ReactNode; of: string;
  segments: { value: number; tone: "brand" | "success" | "warning" | "danger"; label: string }[]; total: number;
}[] }) {
  return <section className="settle-cycle" aria-label={label}>
    {stages.map(stage => <div key={stage.title} className="settle-stage">
      <div className="settle-stage-head"><span>{stage.title}</span>{stage.link && <Link href={stage.link.href}>{stage.link.text} →</Link>}</div>
      <p className="settle-figure">{stage.figure} <small>{stage.of}</small></p>
      <div className="settle-bar" role="img" aria-label={stage.segments.map(s => s.label).join(", ")}>
        {stage.segments.map(s => <i key={s.label} data-tone={s.tone} style={{ width: `${stage.total ? Math.min(100, s.value / stage.total * 100) : 0}%` }} />)}
      </div>
      <div className="settle-legend">{stage.segments.map(s => <span key={s.label}><i data-tone={s.tone} />{s.label}</span>)}</div>
    </div>)}
  </section>;
}

/** Most urgent first; one number, one sentence and one way to fix each item. */
export function SettleList({ items, clear, empty }: { items: SettleItem[]; clear: SettleClear[]; empty: string }) {
  const groups = [...new Set(items.map(i => i.group))];
  return <section className="ops-card settle-list" aria-labelledby="to-settle-title">
    <div className="settle-list-head"><h2 id="to-settle-title">To settle</h2>{items.length > 0 && <small>Most urgent first</small>}</div>
    {groups.map(group => <div key={group} className="settle-group">
      <p>{group}</p>
      {items.filter(i => i.group === group).map(item => <div key={item.key} className="settle-item" data-tone={item.tone}>
        <span className="settle-count">{item.count}</span>
        <div className="min-w-0"><b>{item.title}</b>{item.detail && <small>{item.detail}</small>}</div>
        <Link className={item.primary ? "ops-button-primary" : "ops-button-secondary"} href={item.href}>{item.action}</Link>
      </div>)}
    </div>)}
    {!items.length && <p className="settle-empty">{empty}</p>}
    {clear.map(c => <p key={c.key} className="settle-clear"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.7 2.7L16 10" /></svg>{c.text}</p>)}
  </section>;
}
