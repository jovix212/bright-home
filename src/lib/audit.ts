import { headers } from "next/headers";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./db";
import type { FieldChange } from "./student-lifecycle";

type Client = Prisma.TransactionClient | typeof prisma;
export type AuditActor = { id: string; name: string } | null;

/** Append one change-history entry. Callers pass their transaction to keep it atomic. */
export async function writeAudit(db: Client, entry: {
  entity: string; entityId: string; studentId?: string | null; action: string; summary: string;
  changes?: FieldChange[]; reason?: string | null; actor: AuditActor;
}) {
  await db.auditLog.create({ data: {
    entity: entry.entity, entityId: entry.entityId, studentId: entry.studentId ?? null, action: entry.action,
    summary: entry.summary, changes: (entry.changes ?? []) as unknown as Prisma.InputJsonValue,
    reason: entry.reason?.trim() || null, actorId: entry.actor?.id ?? null, actorName: entry.actor?.name ?? "System",
  } });
}

export function auditChanges(value: unknown): FieldChange[] {
  return Array.isArray(value) ? value.filter((c): c is FieldChange => Boolean(c && typeof c === "object" && "label" in c)) : [];
}

/** Best-effort client details for sign-in history; never trusted for authorization. */
export async function requestDetails() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return { ip: (forwarded || h.get("x-real-ip") || "").slice(0, 64) || null, userAgent: (h.get("user-agent") || "").slice(0, 300) || null };
}

/** A point in time `days` ago; kept out of components so renders stay pure. */
export function daysAgo(days: number) {
  return new Date(Date.now() - days * 864e5);
}
