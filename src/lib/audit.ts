import { headers } from "next/headers";
import type { FieldChange } from "./student-lifecycle";

export { writeAudit } from "./audit-log";
export type { AuditActor } from "./audit-log";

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
