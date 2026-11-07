/**
 * Append-only change history. Dependency-free so finance services can call it
 * inside their own transactions. Callers pass their transaction client.
 */
export type AuditChange = { field: string; label: string; from: string | null; to: string | null };
export type AuditActor = { id: string; name?: string | null } | null;
type AuditDb = {
  auditLog?: { create(args: { data: Record<string, unknown> }): Promise<unknown> };
  user?: { findUnique(args: { where: { id: string }; select: { name: true } }): Promise<{ name: string } | null> };
};

export async function writeAudit(db: unknown, entry: {
  entity: string; entityId: string; studentId?: string | null; action: string; summary: string;
  changes?: AuditChange[]; reason?: string | null; actor: AuditActor;
}) {
  const client = db as AuditDb;
  // Test doubles and partial clients without the audit table are skipped; the real client always has it.
  if (!client?.auditLog?.create) return;
  let actorName = entry.actor?.name ?? null;
  if (entry.actor?.id && !actorName && client.user?.findUnique) actorName = (await client.user.findUnique({ where: { id: entry.actor.id }, select: { name: true } }))?.name ?? null;
  await client.auditLog.create({ data: {
    entity: entry.entity, entityId: entry.entityId, studentId: entry.studentId ?? null, action: entry.action,
    summary: entry.summary.slice(0, 500), changes: entry.changes ?? [], reason: entry.reason?.trim().slice(0, 500) || null,
    actorId: entry.actor?.id ?? null, actorName: actorName ?? "System",
  } });
}

const RM = (n: number | null | undefined) => n === null || n === undefined ? null : `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const auditMoney = RM;

/** Labelled before/after values for the fields that changed. */
export function changed(labels: Record<string, string>, before: Record<string, unknown> | null, after: Record<string, unknown>, format: Record<string, (v: unknown) => string | null> = {}): AuditChange[] {
  const text = (k: string, v: unknown) => v === null || v === undefined || v === "" ? null : format[k] ? format[k](v) : typeof v === "boolean" ? (v ? "On" : "Off") : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  return Object.keys(labels).flatMap(field => {
    const from = before ? text(field, before[field]) : null, to = text(field, after[field]);
    return from === to ? [] : [{ field, label: labels[field], from, to }];
  });
}

/**
 * For writes that have already committed: a failed history entry must never turn
 * a saved change into an error, which could prompt a duplicate retry.
 */
export async function auditAfterCommit(db: unknown, entry: Parameters<typeof writeAudit>[1]) {
  try { await writeAudit(db, entry); } catch (error) { console.error("Change history could not be recorded", error); }
}
