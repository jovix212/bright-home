import crypto from "node:crypto";
import { prisma } from "./db";

/** Links last a year; staff can revoke or replace them at any time. */
export const PARENT_LINK_DAYS = 365;
export const PARENT_DOCUMENT_MONTHS = 12;

export function newParentToken() {
  const token = crypto.randomBytes(32).toString("base64url");
  return { token, hash: hashParentToken(token) };
}
export function hashParentToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Resolve a link to its family key, or null when the link is unknown, revoked,
 * expired, or parent links are switched off. Never reveals which case applied.
 */
export async function resolveParentToken(token: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const [org, access] = await Promise.all([
    prisma.orgSettings.findUnique({ where: { id: 1 } }),
    prisma.parentAccess.findUnique({ where: { tokenHash: hashParentToken(token) } }),
  ]);
  if (!org?.parentPortalEnabled || !access || access.revokedAt || access.expiresAt < new Date()) return null;
  // Throttled usage stamp: at most one write per ten minutes per link.
  if (!access.lastUsedAt || Date.now() - access.lastUsedAt.getTime() > 10 * 60_000) {
    await prisma.parentAccess.update({ where: { id: access.id }, data: { lastUsedAt: new Date(), useCount: { increment: 1 } } }).catch(() => undefined);
  }
  return { access, org };
}

export function documentWindowStart(now = new Date()) {
  const d = new Date(now); d.setUTCMonth(d.getUTCMonth() - PARENT_DOCUMENT_MONTHS); return d;
}
