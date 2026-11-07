"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requestDetails } from "@/lib/audit";
import { phoneKey } from "@/lib/student-lifecycle";
import {
  findLookupFamily, newParentToken,
  PARENT_LOOKUP_MAX_PER_IP, PARENT_LOOKUP_MAX_PER_PHONE, PARENT_LOOKUP_MINUTES, PARENT_LOOKUP_PREFIX, PARENT_LOOKUP_WINDOW_MS,
} from "@/lib/parent-access";

export type ParentLookupState = { error?: string };

const NOT_FOUND = "We couldn't find that mobile number and student ID together. Check both, or contact the centre.";

/**
 * Public: a parent enters their mobile number and one child's student ID. A match
 * opens a one-hour private page for the whole family; every try is recorded and
 * repeated failures are paused for 15 minutes.
 */
export async function startParentLookup(_prev: ParentLookupState, form: FormData): Promise<ParentLookupState> {
  const org = await prisma.orgSettings.findUnique({ where: { id: 1 }, select: { parentPortalEnabled: true } });
  if (!org?.parentPortalEnabled) return { error: "Online documents are not available right now. Please contact the centre." };
  const phone = String(form.get("phone") ?? "").slice(0, 40), code = String(form.get("studentId") ?? "").slice(0, 40);
  if (!phone.trim() || !code.trim()) return { error: "Enter your mobile number and a student ID." };
  const { ip, userAgent } = await requestDetails();
  const key = phoneKey(phone).slice(0, 20), since = new Date(Date.now() - PARENT_LOOKUP_WINDOW_MS);
  const [byIp, byPhone] = await Promise.all([
    ip ? prisma.loginEvent.count({ where: { email: { startsWith: PARENT_LOOKUP_PREFIX }, success: false, ip, createdAt: { gte: since } } }) : 0,
    key ? prisma.loginEvent.count({ where: { email: `${PARENT_LOOKUP_PREFIX}${key}`, success: false, createdAt: { gte: since } } }) : 0,
  ]);
  if (byIp >= PARENT_LOOKUP_MAX_PER_IP || byPhone >= PARENT_LOOKUP_MAX_PER_PHONE) return { error: "Too many tries. Please wait 15 minutes and try again, or contact the centre." };
  const family = await findLookupFamily(phone, code);
  await prisma.loginEvent.create({ data: { email: `${PARENT_LOOKUP_PREFIX}${key || "invalid"}`, success: Boolean(family), ip, userAgent: `parent-lookup|${userAgent ?? ""}`.slice(0, 300) } });
  if (!family) return { error: NOT_FOUND };
  const { token, hash } = newParentToken();
  // No staff creator: this is the parent's own short session, not a link staff sent.
  await prisma.parentAccess.create({ data: { phoneKey: family, tokenHash: hash, createdById: null, expiresAt: new Date(Date.now() + PARENT_LOOKUP_MINUTES * 60_000) } });
  redirect(`/p/${token}`);
}
