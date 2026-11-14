import crypto from "node:crypto";
import { prisma } from "./db";
import { phoneKey } from "./student-lifecycle";

export const PARENT_DOCUMENT_MONTHS = 12;

export function newParentToken() {
  const token = crypto.randomBytes(32).toString("base64url");
  return { token, hash: hashParentToken(token) };
}
export function hashParentToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Resolve a lookup session to its family key, or null when it is unknown, revoked,
 * expired, made by staff, or parent access is switched off. Never reveals which case applied.
 */
export async function resolveParentToken(token: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const [org, access] = await Promise.all([
    prisma.orgSettings.findUnique({ where: { id: 1 } }),
    prisma.parentAccess.findUnique({ where: { tokenHash: hashParentToken(token) } }),
  ]);
  // Only a parent's own lookup opens the page; links staff once sent by hand (createdById set) no longer do.
  if (!org?.parentPortalEnabled || !access || access.createdById !== null || access.revokedAt || access.expiresAt < new Date()) return null;
  // Throttled usage stamp: at most one write per ten minutes per link.
  if (!access.lastUsedAt || Date.now() - access.lastUsedAt.getTime() > 10 * 60_000) {
    await prisma.parentAccess.update({ where: { id: access.id }, data: { lastUsedAt: new Date(), useCount: { increment: 1 } } }).catch(() => undefined);
  }
  return { access, org };
}

export function documentWindowStart(now = new Date()) {
  const d = new Date(now); d.setUTCMonth(d.getUTCMonth() - PARENT_DOCUMENT_MONTHS); return d;
}

/** A parent's own lookup opens a short session. */
export const PARENT_LOOKUP_MINUTES = 60;
/** Failed lookups allowed in the window, per device address and per mobile number. */
export const PARENT_LOOKUP_WINDOW_MS = 15 * 60_000;
export const PARENT_LOOKUP_MAX_PER_IP = 10;
export const PARENT_LOOKUP_MAX_PER_PHONE = 5;
/** Lookups are counted in LoginEvent under this prefix, kept apart from staff sign-ins. */
export const PARENT_LOOKUP_PREFIX = "parent:";

/**
 * The family a parent may see: the mobile number must be one the centre holds
 * for that child (the main parent mobile, or an extra contact number added to
 * the child's record), and the student ID must be that child's. Returns the
 * child's family key, or null without saying which part was wrong.
 */
export async function findLookupFamily(phone: string, studentCode: string): Promise<string | null> {
  const key = phoneKey(phone), code = studentCode.trim();
  if (key.length < 9 || key.length > 12 || !code || code.length > 40) return null;
  const child = await prisma.student.findFirst({
    where: { studentCode: { equals: code, mode: "insensitive" }, OR: [{ phoneKey: key }, { contacts: { some: { phoneKey: key } } }] },
    select: { phoneKey: true },
  });
  return child?.phoneKey || null;
}
