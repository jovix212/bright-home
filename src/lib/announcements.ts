import { prisma } from "./db";
import { getOrgSettingsWithoutLogo, appIdentity } from "./org";
import { auditAfterCommit, type AuditActor } from "./audit-log";
import { eligibleMonth } from "./tuition-calculation";
import { previewMonthlyBatch } from "./tuition-billing";
import { sendTelegram, renderMonthlyMessage, joinUrl, splitTarget, type TelegramResult } from "./telegram";
import { ANNOUNCEMENT, ANNOUNCEMENT_START, ANNOUNCEMENT_STUCK_MS } from "./lifecycles";

export const MONTHLY = "MONTHLY_INVOICES";
export const GENERAL = "GENERAL";
/** A post still "sending" after this long was interrupted and may be retried. */

export function telegramToken() {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
}

/** What the screens need to know. Never includes the token itself. */
export async function telegramSetup() {
  const org = await getOrgSettingsWithoutLogo();
  const hasToken = Boolean(telegramToken());
  return {
    hasToken, channel: org.telegramChannel, inviteLink: org.telegramInviteLink,
    joinUrl: joinUrl(org.telegramChannel, org.telegramInviteLink),
    autoMonthly: org.telegramAutoMonthly, template: org.telegramMonthlyMessage,
    ready: hasToken && Boolean(org.telegramChannel),
    centre: org.name || appIdentity(org).appName,
  };
}

export const MAIN_DESTINATION = "main";
export type Destination = { id: string; name: string; chat: string; topicId: number | null; joinUrl: string };

/**
 * Every place a general announcement can go: the main channel from Settings
 * first, then the extra channels and group topics that are switched on.
 */
export async function telegramDestinations(): Promise<Destination[]> {
  const [org, extra] = await Promise.all([
    getOrgSettingsWithoutLogo(),
    prisma.telegramChannel.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
  ]);
  const main = splitTarget(org.telegramChannel);
  return [
    ...(main.chat ? [{ id: MAIN_DESTINATION, name: "Main channel", ...main, joinUrl: joinUrl(org.telegramChannel, org.telegramInviteLink) }] : []),
    ...extra.map(c => ({ id: c.id, name: c.name, chat: c.chat, topicId: c.topicId, joinUrl: joinUrl(c.chat, c.inviteLink) })),
  ];
}

/**
 * Students across the whole centre (not one teacher's scope) with subjects this
 * month but no invoice yet: those Monthly billing can invoice now (`ready`), and
 * those it can't until someone fixes them, such as a missing fee (`needsFixing`).
 * The month counts as done for Telegram when nothing is ready, so one student
 * waiting on a fix does not hold back every other family's announcement.
 */
export async function studentsLeftToInvoice(month: string) {
  const students = await prisma.student.findMany({ where: { active: true }, select: {
    id: true,
    enrollments: { select: { startMonth: true, endMonth: true } },
    invoices: { where: { billingMonth: month }, select: { id: true }, take: 1 },
  } });
  const waiting = students.filter(s => !s.invoices.length && s.enrollments.some(e => eligibleMonth(e.startMonth, e.endMonth, month))).map(s => s.id);
  if (!waiting.length) return { ready: 0, needsFixing: 0 };
  const ready = (await previewMonthlyBatch(waiting, month)).filter(p => !p.error && !p.existingId).length;
  return { ready, needsFixing: waiting.length - ready };
}

export async function monthlyMessage(month: string, origin: string) {
  const setup = await telegramSetup();
  return renderMonthlyMessage(setup.template, { centre: setup.centre, month, link: `${origin}/parents` });
}

/** Sends a claimed row and records the outcome on it. Always settles the row. */
async function deliver(id: string, actor: AuditActor): Promise<TelegramResult> {
  const row = await prisma.announcement.findUniqueOrThrow({ where: { id } });
  const org = await getOrgSettingsWithoutLogo();
  let result: TelegramResult;
  // A post made for an extra channel or topic keeps its own target; everything else goes to the main channel.
  const target = row.chat ? { chat: row.chat, topicId: row.topicId ?? null } : splitTarget(org.telegramChannel);
  try { result = await sendTelegram({ token: telegramToken(), channel: target.chat, topicId: target.topicId, text: row.text }); }
  catch { result = { ok: false, error: "Could not reach Telegram. Try again in a few minutes." }; }
  // Settles only a row still SENDING, so a late result can't overwrite a later outcome.
  await prisma.announcement.updateMany({ where: { id, status: { in: [...(result.ok ? ANNOUNCEMENT.delivered : ANNOUNCEMENT.failed).from] } }, data: result.ok
    ? { status: ANNOUNCEMENT.delivered.to, messageId: result.messageId, error: null, sentAt: new Date() }
    : { status: ANNOUNCEMENT.failed.to, error: result.error } });
  await auditAfterCommit(prisma, { entity: "Announcement", entityId: id, action: result.ok ? "POST" : "POST_FAILED", actor,
    summary: `${row.kind === MONTHLY ? `Monthly invoices announcement${row.billingMonth ? ` (${row.billingMonth})` : ""}` : "Announcement"} ${result.ok ? "posted to Telegram" : "could not be posted"}` });
  return result;
}

/**
 * Claims, then posts. The unique billingMonth makes a second monthly post for
 * the same month impossible, even if two people press at once.
 */
export async function postAnnouncement(input: { kind: typeof MONTHLY | typeof GENERAL; billingMonth?: string; text: string; actor: AuditActor; byName: string; destination?: Destination }): Promise<TelegramResult> {
  // The main channel is stored blank so it always follows the current setting.
  const to = input.destination && input.destination.id !== MAIN_DESTINATION ? input.destination : null;
  let id: string;
  try {
    ({ id } = await prisma.announcement.create({ data: {
      kind: input.kind, billingMonth: input.kind === MONTHLY ? input.billingMonth : null, text: input.text,
      status: ANNOUNCEMENT_START, sentAt: new Date(), sentById: input.actor?.id ?? null, sentByName: input.byName,
      ...(to ? { channelName: to.name, chat: to.chat, topicId: to.topicId } : {}),
    } }));
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") return { ok: false, error: "This month has already been announced." };
    throw error;
  }
  return deliver(id, input.actor);
}

/** Re-sends a failed post, or one interrupted mid-send, keeping its wording. */
export async function retryAnnouncement(id: string, actor: AuditActor): Promise<TelegramResult> {
  const cutoff = new Date(Date.now() - ANNOUNCEMENT_STUCK_MS);
  const { count } = await prisma.announcement.updateMany({
    where: { id, OR: [{ status: "FAILED" }, { status: "SENDING", sentAt: { lt: cutoff } }] },
    data: { status: ANNOUNCEMENT.retry.to, error: null, sentAt: new Date() },
  });
  if (!count) return { ok: false, error: "This post is already sent or being sent." };
  return deliver(id, actor);
}

/**
 * Called after monthly invoices are issued. Posts once, only when the switch
 * is on, Telegram is set up, and no student is left to invoice for the month.
 */
export async function announceMonthIfComplete(month: string, origin: string, actor: AuditActor) {
  try {
    const setup = await telegramSetup();
    if (!setup.autoMonthly || !setup.ready) return;
    if (await prisma.announcement.findUnique({ where: { billingMonth: month }, select: { id: true } })) return;
    if ((await studentsLeftToInvoice(month)).ready) return;
    await postAnnouncement({ kind: MONTHLY, billingMonth: month, text: await monthlyMessage(month, origin), actor, byName: "Automatic" });
  } catch (error) {
    // Invoices are already issued; a Telegram problem must never surface as a billing error.
    console.error("Monthly announcement failed", error instanceof Error ? error.message : error);
  }
}
