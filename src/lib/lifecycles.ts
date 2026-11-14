/**
 * Every stored record that moves through states, declared in one place.
 *
 * Read docs/STATE_MACHINES.md for the picture of each one. tests/lifecycles.test.mjs keeps the code and
 * this file in step: it fails when server code writes one of these statuses as a bare string.
 *
 * A move lists the states a record may come FROM and the state it goes TO. Server code writes a move as a
 * conditional update, `updateMany({ where: { id, status: { in: [...MOVE.from] } }, data: { status: MOVE.to } })`,
 * and treats count 0 as "someone else already moved it". A stale page or a double click then can't make an
 * illegal move, and no read-then-write race is possible.
 *
 * Pure: no database access, safe to import from client components.
 */
export { STUDENT_STATUSES, studentMoveProblem, type StudentStatus } from "./student-lifecycle";

type Move<S extends string> = { readonly from: readonly S[]; readonly to: S };
const moves = <S extends string>() => <M extends Record<string, Move<S>>>(m: M) => m;

/** True when `state` is one this move may start from. */
export function canMove<S extends string>(move: Move<S>, state: string): state is S {
  return (move.from as readonly string[]).includes(state);
}

// ── Invoice ──────────────────────────────────────────────────────────────────
// DRAFT ──issue──▶ SENT (shown as "Unpaid") ◀──payments──▶ PAID
// Payments decide SENT vs PAID (invoiceStatusFor); staff never pick it.
export const INVOICE_STATES = ["DRAFT", "SENT", "PAID"] as const;
export type InvoiceStatus = typeof INVOICE_STATES[number];

/** Where a new invoice starts: a manual one as a draft; a monthly or go-live (opening) one already issued. */
export const INVOICE_START = { manual: "DRAFT", monthly: "SENT", opening: "SENT" } as const satisfies Record<string, InvoiceStatus>;

export const INVOICE = moves<InvoiceStatus>()({
  /** Staff issue a draft. Existing student credit is applied in the same transaction. */
  issue: { from: ["DRAFT"], to: "SENT" },
  /** Without the student-accounts module only: marked paid by hand, no payment record. */
  markPaidByHand: { from: ["DRAFT", "SENT"], to: "PAID" },
  /** Undo of markPaidByHand: allowed only while no payment is recorded against the invoice. */
  reopenToDraft: { from: ["PAID"], to: "DRAFT" },
});

/** The status payments give an issued invoice: PAID once nothing is left to pay, otherwise SENT. */
export function invoiceStatusFor(due: number): "SENT" | "PAID" {
  return due <= 0 ? "PAID" : "SENT";
}

// ── Class (attendance session) ───────────────────────────────────────────────
// HELD ◀──cancel / restore──▶ CANCELLED. Attendance can only be marked while HELD.
export const CLASS_STATES = ["HELD", "CANCELLED"] as const;
export type ClassStatus = typeof CLASS_STATES[number];
export const CLASS = moves<ClassStatus>()({
  cancel: { from: ["HELD"], to: "CANCELLED" },
  restore: { from: ["CANCELLED"], to: "HELD" },
});

// ── Telegram announcement ────────────────────────────────────────────────────
// (new) ─▶ SENDING ─▶ SENT
//              └────▶ FAILED ──retry──▶ SENDING
// A post stuck in SENDING (the server stopped mid-send) can be retried after ANNOUNCEMENT_STUCK_MS.
export const ANNOUNCEMENT_STATES = ["SENDING", "SENT", "FAILED"] as const;
export type AnnouncementStatus = typeof ANNOUNCEMENT_STATES[number];
export const ANNOUNCEMENT_START: AnnouncementStatus = "SENDING";
export const ANNOUNCEMENT = moves<AnnouncementStatus>()({
  delivered: { from: ["SENDING"], to: "SENT" },
  failed: { from: ["SENDING"], to: "FAILED" },
  /** From FAILED at any time; from SENDING only once it is older than ANNOUNCEMENT_STUCK_MS. */
  retry: { from: ["FAILED", "SENDING"], to: "SENDING" },
});
export const ANNOUNCEMENT_STUCK_MS = 5 * 60_000;

// ── Online registration (a parent's own form) ────────────────────────────────
// (new) ─▶ PENDING ──approve──▶ APPROVED (a Student record is created in the same transaction)
//                 └──decline──▶ DECLINED
// A decided registration never moves again; a declined family registers afresh.
export const REGISTRATION_STATES = ["PENDING", "APPROVED", "DECLINED"] as const;
export type RegistrationStatus = typeof REGISTRATION_STATES[number];
export const REGISTRATION_START: RegistrationStatus = "PENDING";
export const REGISTRATION = moves<RegistrationStatus>()({
  approve: { from: ["PENDING"], to: "APPROVED" },
  decline: { from: ["PENDING"], to: "DECLINED" },
});
