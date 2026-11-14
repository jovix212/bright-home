"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { auditAfterCommit, changed } from "@/lib/audit-log";
import { validMonth } from "@/lib/tuition-calculation";
import { requestOrigin } from "@/lib/request-origin";
import { telegramSetup, telegramToken, telegramDestinations, postAnnouncement, retryAnnouncement, monthlyMessage, MONTHLY, GENERAL } from "@/lib/announcements";
import { checkTelegram, parseTelegramTarget, joinTarget, validInviteLink, MAX_POST_LENGTH, MAX_TEMPLATE_LENGTH, type TelegramCheck } from "@/lib/telegram";

const MAX_EXTRA_CHANNELS = 20;
const BAD_TARGET = "Enter the channel as @name or its -100… id. For one topic in a group, paste the topic's link.";

export type AnnounceResult = { ok: true; message: string } | { ok: false; error: string };

function refresh() {
  revalidatePath("/announcements");
  revalidatePath("/settings/telegram");
  revalidatePath("/invoices/monthly");
}

export async function saveTelegramSettings(input: { channel: string; inviteLink: string; autoMonthly: boolean; template: string }): Promise<AnnounceResult> {
  requireFeature("announcements");
  const actor = await requireAdmin();
  const inviteLink = input.inviteLink.trim(), template = input.template.trim();
  const target = input.channel.trim() ? parseTelegramTarget(input.channel) : null;
  if (input.channel.trim() && !target) return { ok: false, error: BAD_TARGET };
  const channel = target ? joinTarget(target) : "";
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
  const target = parseTelegramTarget(channel);
  if (!target) return { ok: false, error: BAD_TARGET };
  return checkTelegram({ token: telegramToken(), channel: target.chat, topicId: target.topicId });
}

/** An extra place to post: another channel, or one topic inside a group with Topics. Owner only. */
export async function addTelegramChannel(input: { name: string; channel: string; inviteLink: string }): Promise<AnnounceResult> {
  requireFeature("announcements");
  const actor = await requireAdmin();
  const name = input.name.trim().slice(0, 40), inviteLink = input.inviteLink.trim();
  const target = parseTelegramTarget(input.channel);
  if (!name) return { ok: false, error: "Give it a name staff will recognise, e.g. Exam news." };
  if (!target) return { ok: false, error: BAD_TARGET };
  if (!validInviteLink(inviteLink)) return { ok: false, error: "The invite link should start with https://t.me/" };
  const [existing, main] = await Promise.all([prisma.telegramChannel.findMany(), telegramSetup()]);
  if (existing.length >= MAX_EXTRA_CHANNELS) return { ok: false, error: `You can keep up to ${MAX_EXTRA_CHANNELS} extra channels. Remove one first.` };
  if (existing.some(c => c.name.toLowerCase() === name.toLowerCase()) || name.toLowerCase() === "main channel") return { ok: false, error: "Another channel already has that name." };
  if (joinTarget(target) === main.channel || existing.some(c => c.chat === target.chat && c.topicId === target.topicId)) return { ok: false, error: "That channel or topic is already on the list." };
  const row = await prisma.telegramChannel.create({ data: { name, chat: target.chat, topicId: target.topicId, inviteLink, sortOrder: existing.length } });
  await auditAfterCommit(prisma, { entity: "Settings", entityId: "telegram", action: "UPDATE", actor, summary: `Added Telegram channel “${row.name}”` });
  refresh();
  revalidatePath("/parents");
  return { ok: true, message: `“${row.name}” added.` };
}

/** Removes it from the list. Posts already sent keep the name they went to. */
export async function removeTelegramChannel(id: string): Promise<AnnounceResult> {
  requireFeature("announcements");
  const actor = await requireAdmin();
  if (typeof id !== "string" || !id || id.length > 64) return { ok: false, error: "Channel not found." };
  const row = await prisma.telegramChannel.findUnique({ where: { id } });
  if (!row) return { ok: false, error: "Channel not found." };
  await prisma.telegramChannel.deleteMany({ where: { id } });
  await auditAfterCommit(prisma, { entity: "Settings", entityId: "telegram", action: "UPDATE", actor, summary: `Removed Telegram channel “${row.name}”` });
  refresh();
  revalidatePath("/parents");
  return { ok: true, message: `“${row.name}” removed.` };
}

/** Posts one message to each chosen place. With nothing chosen it goes to the main channel, as before. */
export async function postGeneralAnnouncement(text: string, destinationIds: string[] = []): Promise<AnnounceResult> {
  requireFeature("announcements");
  const actor = await requirePermission("announcement.send");
  const body = text.trim();
  if (!body) return { ok: false, error: "Write the announcement first." };
  if (body.length > MAX_POST_LENGTH) return { ok: false, error: `Keep the announcement under ${MAX_POST_LENGTH.toLocaleString("en-MY")} characters.` };
  const [setup, all] = await Promise.all([telegramSetup(), telegramDestinations()]);
  if (!setup.hasToken || !all.length) return { ok: false, error: "Telegram is not set up yet." };
  const wanted = Array.isArray(destinationIds) ? [...new Set(destinationIds.filter(id => typeof id === "string"))].slice(0, 30) : [];
  const chosen = wanted.length ? all.filter(d => wanted.includes(d.id)) : all.slice(0, 1);
  if (!chosen.length || (wanted.length && chosen.length !== wanted.length)) return { ok: false, error: "Choose where to post. The list of channels has changed; reload the page." };
  const failed: string[] = [];
  for (const destination of chosen) {
    const result = await postAnnouncement({ kind: GENERAL, text: body, actor, byName: actor.name, destination });
    if (!result.ok) failed.push(`${destination.name}: ${result.error}`);
  }
  refresh();
  if (failed.length) return { ok: false, error: `${chosen.length - failed.length} of ${chosen.length} posted. ${failed.join(" ")} Use Retry in the list below.` };
  return { ok: true, message: chosen.length === 1 ? `Posted to ${chosen[0].name}.` : `Posted to ${chosen.length} channels: ${chosen.map(d => d.name).join(", ")}.` };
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

