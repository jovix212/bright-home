"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { announceMonthNow, retryAnnouncementAction } from "@/app/actions/announcements";

type State =
  | { kind: "sent"; when: string }
  | { kind: "failed"; id: string; error: string }
  | { kind: "sending"; id: string }
  | { kind: "waiting"; left: number; fixing: number; issued: number; auto: boolean };

/** One line on Monthly billing: has this month been announced on Telegram? */
export function MonthAnnounce({ month, monthName, state }: { month: string; monthName: string; state: State }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(""), [done, setDone] = useState("");
  const [pending, start] = useTransition();
  const run = (action: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) => start(async () => {
    setError(""); setDone("");
    const result = await action();
    setConfirming(false);
    if (result.ok) setDone(result.message); else setError(result.error);
    router.refresh();
  });

  if (state.kind === "sent") return <div role="status" className="ops-banner">
    <span className="ops-pill" data-tone="success">Telegram</span><span className="text-sm">Parents were told {monthName}&apos;s invoices are ready on {state.when}.</span>
  </div>;

  const tone = state.kind === "failed" ? "danger" : undefined;
  const text = state.kind === "failed" ? `The Telegram post for ${monthName} did not go through. ${state.error}`
    : state.kind === "sending" ? `Posting ${monthName}'s announcement to Telegram…`
    : state.issued === 0 ? `Parents will be told on Telegram once ${monthName}'s invoices are issued.`
    : state.left > 0 ? `${state.left} student${state.left === 1 ? "" : "s"} still to invoice for ${monthName}. ${state.auto ? "Parents are told on Telegram when the last one is issued." : "Parents have not been told on Telegram yet."}`
    : state.fixing > 0 ? `Every student who can be invoiced for ${monthName} has been. ${state.fixing} need${state.fixing === 1 ? "s" : ""} fixing first and won't get an invoice until then. Parents have not been told on Telegram yet.`
    : `All ${monthName} invoices are issued. Parents have not been told on Telegram yet.`;
  const canAnnounce = state.kind === "waiting" && state.issued > 0;

  return <div role="status" className="ops-banner" data-tone={tone}>
    <span className="ops-pill" data-tone={state.kind === "failed" ? "danger" : "info"}>Telegram</span>
    <span className="text-sm">{text}</span>
    <span className="flex flex-wrap items-center gap-2 ml-auto">
      {state.kind !== "waiting" && <button type="button" className="ops-button-secondary" disabled={pending} onClick={() => run(() => retryAnnouncementAction(state.id))}>{pending ? "Retrying…" : "Retry"}</button>}
      {canAnnounce && (confirming ? <>
        <span className="text-sm">Tell every parent in the channel now?</span>
        <button type="button" className="ops-button-secondary" onClick={() => setConfirming(false)} disabled={pending}>Cancel</button>
        <button type="button" className="ops-button-primary" onClick={() => run(() => announceMonthNow(month))} disabled={pending}>{pending ? "Posting…" : "Yes, announce"}</button>
      </> : <button type="button" className="ops-button-secondary" onClick={() => setConfirming(true)}>Announce now</button>)}
    </span>
    {error && <span role="alert" className="ops-error basis-full">{error}</span>}
    {done && <span className="text-sm text-[var(--success)] basis-full">{done}</span>}
  </div>;
}
