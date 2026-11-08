"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { auditAfterCommit, changed } from "@/lib/audit-log";
import { validMonth } from "@/lib/tuition-calculation";
import { requestOrigin } from "@/lib/request-origin";
import { telegramSetup, telegramToken, postAnnouncement, retryAnnouncement, monthlyMessage, MONTHLY, GENERAL } from "@/lib/announcements";
import { checkTelegram, validChannel, validInviteLink, MAX_POST_LENGTH, MAX_TEMPLATE_LENGTH, type TelegramCheck } from "@/lib/telegram";

export type AnnounceResult = { ok: true; message: string } | { ok: false; error: string };

function refresh() {
  revalidatePath("/announcements");
  revalidatePath("/settings/telegram");
  revalidatePath("/invoices/monthly");
}

export async function saveTelegramSettings(input: { channel: string; inviteLink: string; autoMonthly: boolean; template: string }): Promise<AnnounceResult> {
  requireFeature("announcements");
  const actor = await requireAdmin();
  const channel = input.channel.trim(), inviteLink = input.inviteLink.trim(), template = input.template.trim();
  if (channel && !validChannel(channel)) return { ok: false, error: "Enter the channel as @name (public) or its -100… id (private)." };
  if (!validInviteLink(inviteLink)) return { ok: false, error: "The invite link should start with https://t.me/" };
  if (template.length > MAX_TEMPLATE_LENGTH) return { ok: false, error: `Keep the message under ${MAX_TEMPLATE_LENGTH.toLocaleString("en-MY")} characters.` };
  if (input.autoMonthly && !channel) return { ok: false, error: "Set the channel before switching on automatic posts." };
  const before = await prisma.orgSettings.findUnique({ where: { id: 1 } });
  const after = await prisma.orgSettings.update({ where: { id: 1 }, data: {
    telegramChannel: channel, telegramInviteLink: inviteLink, telegramAutoMonthly: Boolean(input.autoMonthly), telegramMonthlyMessage: template,
  } });
  await auditAfterCommit(prisma, { entity: "Settings", entityId: "telegram", action: "UPDATE", actor, summary: "Updated Telegram settings",
    changes: changed({ telegramChannel: "Telegram channel", telegramInviteLink: "Invite link", telegramAutoMonthly: "Announce monthly invoices automatically", telegramMonthlyMessage: "Monthly message" }, before, after) });
  refresh();
  revalidatePath("/parents");
  return { ok: true, message: "Telegram settings saved." };
}

export async function checkTelegramConnection(channel: string): Promise<TelegramCheck> {
  requireFeature("announcements");
  await requireAdmin();
  return checkTelegram({ token: telegramToken(), channel: channel.trim() });
}

export async function postGeneralAnnouncement(text: string): Promise<AnnounceResult> {
  requireFeature("announcements");
  const actor = await requirePermission("announcement.send");
  const body = text.trim();
  if (!body) return { ok: false, error: "Write the announcement first." };
  if (body.length > MAX_POST_LENGTH) return { ok: false, error: `Keep the announcement under ${MAX_POST_LENGTH.toLocaleString("en-MY")} characters.` };
  if (!(await telegramSetup()).ready) return { ok: false, error: "Telegram is not set up yet." };
  const result = await postAnnouncement({ kind: GENERAL, text: body, actor, byName: actor.name });
  refresh();
  return result.ok ? { ok: true, message: "Posted to the Telegram channel." } : { ok: false, error: result.error };
}

export async function announceMonthNow(month: string): Promise<AnnounceResult> {
  requireFeature("announcements");
  requireFeature("tuitionBilling");
  const actor = await requirePermission("announcement.send");
  if (!validMonth(month)) return { ok: false, error: "Choose a valid month." };
  if (!(await telegramSetup()).ready) return { ok: false, error: "Telegram is not set up yet." };
  const origin = await requestOrigin();
  if (!origin) return { ok: false, error: "Could not work out this site's address for the parents link." };
  const result = await postAnnouncement({ kind: MONTHLY, billingMonth: month, text: await monthlyMessage(month, origin), actor, byName: actor.name });
  refresh();
  return result.ok ? { ok: true, message: "Parents have been told the invoices are ready." } : { ok: false, error: result.error };
}

export async function retryAnnouncementAction(id: string): Promise<AnnounceResult> {
  requireFeature("announcements");
  const actor = await requirePermission("announcement.send");
  if (typeof id !== "string" || !id || id.length > 64) return { ok: false, error: "Post not found." };
  const result = await retryAnnouncement(id, actor);
  refresh();
  return result.ok ? { ok: true, message: "Posted to the Telegram channel." } : { ok: false, error: result.error };
}

