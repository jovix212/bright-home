/**
 * Telegram channel posting. Dependency-free so tests can load it directly;
 * callers pass the bot token (a server secret) and, in tests, a fake fetch.
 * Posts are plain text: no parse mode, so wording never needs escaping.
 */

export const DEFAULT_MONTHLY_MESSAGE =
  "{centre}: invoices for {month} are ready. View and download yours at {link} with your mobile number and your child's student ID.";
export const MAX_TEMPLATE_LENGTH = 1000;
export const MAX_POST_LENGTH = 4000;
export const PLACEHOLDERS = ["{centre}", "{month}", "{link}"] as const;

type Fetcher = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ status: number; json(): Promise<unknown> }>;
export type TelegramResult = { ok: true; messageId: number } | { ok: false; error: string };
export type TelegramCheck = { ok: true; title: string } | { ok: false; error: string };

/** "@channelname" (public) or "-100…" (private channel id). */
export function validChannel(value: string) {
  return /^@[A-Za-z][A-Za-z0-9_]{3,31}$/.test(value) || /^-100\d{5,15}$/.test(value);
}

/**
 * A place to post: a channel or group, and optionally one topic inside a group
 * that has Topics switched on. Stored as "chat" or "chat/topic" (e.g. "-1001234567890/5").
 */
export type TelegramTarget = { chat: string; topicId: number | null };

const TOPIC = /^[1-9]\d{0,9}$/;

/** Reads "chat" or "chat/topic". The chat is returned as typed; check it with validChannel. */
export function splitTarget(value: string): TelegramTarget {
  const [chat, topic = ""] = value.trim().split("/");
  return { chat, topicId: TOPIC.test(topic) ? Number(topic) : null };
}
export function joinTarget(target: TelegramTarget) {
  return target.topicId ? `${target.chat}/${target.topicId}` : target.chat;
}

/**
 * What staff may type or paste: "@name", a "-100…" id, either with "/topic", or a
 * topic link copied from Telegram ("https://t.me/c/1234567890/5", "https://t.me/groupname/5").
 * Returns null when it is none of these.
 */
export function parseTelegramTarget(value: string): TelegramTarget | null {
  const text = value.trim();
  const privateLink = /^https:\/\/t\.me\/c\/(\d{5,15})\/(\d{1,10})(?:\/\d+)?\/?$/.exec(text);
  if (privateLink) return TOPIC.test(privateLink[2]) ? { chat: `-100${privateLink[1]}`, topicId: Number(privateLink[2]) } : null;
  const publicLink = /^https:\/\/t\.me\/([A-Za-z][A-Za-z0-9_]{3,31})\/(\d{1,10})(?:\/\d+)?\/?$/.exec(text);
  if (publicLink) return TOPIC.test(publicLink[2]) ? { chat: `@${publicLink[1]}`, topicId: Number(publicLink[2]) } : null;
  const parts = text.split("/");
  if (parts.length > 2 || !validChannel(parts[0])) return null;
  if (parts.length === 2 && !TOPIC.test(parts[1])) return null;
  return { chat: parts[0], topicId: parts.length === 2 ? Number(parts[1]) : null };
}

/** Blank, or a t.me invite/channel link. */
export function validInviteLink(value: string) {
  return value === "" || /^https:\/\/t\.me\/(?:\+|joinchat\/)?[A-Za-z0-9_-]{4,64}$/.test(value);
}

/** Where parents tap to join: the invite link, else the public channel's address. */
export function joinUrl(channel: string, inviteLink: string) {
  if (inviteLink) return inviteLink;
  const chat = channel.split("/")[0];
  return /^@[A-Za-z][A-Za-z0-9_]{3,31}$/.test(chat) ? `https://t.me/${chat.slice(1)}` : "";
}

export function monthLabel(month: string) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) return month;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)).toLocaleString("en-MY", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Fill {centre}, {month} and {link}. Unknown braces are left as typed. */
export function renderMonthlyMessage(template: string, values: { centre: string; month: string; link: string }) {
  const text = (template.trim() || DEFAULT_MONTHLY_MESSAGE)
    .replaceAll("{centre}", values.centre.trim() || "The centre")
    .replaceAll("{month}", monthLabel(values.month))
    .replaceAll("{link}", values.link);
  return text.slice(0, MAX_POST_LENGTH);
}

function scrub(message: string, token: string) {
  return token ? message.split(token).join("•••") : message;
}

/** Plain-language reason for a Telegram refusal. Never includes the token. */
export function explainTelegramError(status: number, description: string) {
  const text = description.toLowerCase();
  if (status === 401 || text.includes("unauthorized")) return "The bot token is not valid. Renew it with @BotFather and update TELEGRAM_BOT_TOKEN.";
  if (status === 429) return "Telegram asked us to slow down. Try again in a minute.";
  if (text.includes("topic_closed") || text.includes("topic closed")) return "That topic is closed in the Telegram group. Reopen the topic, or let the bot manage topics, then try again.";
  if (text.includes("thread not found") || text.includes("topic")) return "Telegram cannot find that topic in the group. Copy the topic's link again and check Topics is switched on.";
  if (text.includes("chat not found")) return "Telegram cannot find this channel. Check the channel name and that the bot has been added to it.";
  if (status === 403 || text.includes("not enough rights") || text.includes("not a member")) return "The bot cannot post in this channel. Make it an admin with permission to post messages.";
  if (text.includes("message is too long")) return "The message is too long for Telegram.";
  return "Telegram did not accept the message. Check the channel settings and try again.";
}

async function call(method: string, token: string, payload: Record<string, unknown>, fetcher: Fetcher) {
  const response = await fetcher(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
    signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(10_000) : undefined,
  });
  const body = await response.json().catch(() => ({})) as { ok?: boolean; result?: Record<string, unknown>; description?: string };
  return { status: response.status, ok: body.ok === true, result: body.result ?? {}, description: String(body.description ?? "") };
}

/**
 * A group's "General" topic has id 1, but Telegram refuses a post that names it
 * ("message thread not found"). Posts for General go to the group with no topic field.
 */
export const GENERAL_TOPIC_ID = 1;
export function threadField(topicId?: number | null) {
  return topicId && topicId !== GENERAL_TOPIC_ID ? { message_thread_id: topicId } : {};
}

export async function sendTelegram(input: { token: string; channel: string; topicId?: number | null; text: string; fetcher?: Fetcher }): Promise<TelegramResult> {
  if (!input.token) return { ok: false, error: "No bot token is set on the server (TELEGRAM_BOT_TOKEN)." };
  if (!validChannel(input.channel)) return { ok: false, error: "Set the Telegram channel in Settings first." };
  const text = input.text.trim();
  if (!text) return { ok: false, error: "The message is empty." };
  if (text.length > MAX_POST_LENGTH) return { ok: false, error: `Keep the message under ${MAX_POST_LENGTH.toLocaleString("en-MY")} characters.` };
  try {
    const reply = await call("sendMessage", input.token, { chat_id: input.channel, ...threadField(input.topicId), text, link_preview_options: { is_disabled: true } }, input.fetcher ?? (fetch as unknown as Fetcher));
    const messageId = Number(reply.result.message_id);
    return reply.ok && Number.isInteger(messageId) ? { ok: true, messageId } : { ok: false, error: explainTelegramError(reply.status, reply.description) };
  } catch (error) {
    console.error("Telegram send failed", scrub(error instanceof Error ? error.message : String(error), input.token));
    return { ok: false, error: "Could not reach Telegram. Try again in a few minutes." };
  }
}

/** Confirms the bot can post in the channel without posting anything. */
export async function checkTelegram(input: { token: string; channel: string; topicId?: number | null; fetcher?: Fetcher }): Promise<TelegramCheck> {
  if (!input.token) return { ok: false, error: "No bot token is set on the server (TELEGRAM_BOT_TOKEN)." };
  if (!validChannel(input.channel)) return { ok: false, error: "Enter the channel as @name or its -100… id." };
  const fetcher = input.fetcher ?? (fetch as unknown as Fetcher);
  try {
    const me = await call("getMe", input.token, {}, fetcher);
    if (!me.ok) return { ok: false, error: explainTelegramError(me.status, me.description) };
    const chat = await call("getChat", input.token, { chat_id: input.channel }, fetcher);
    if (!chat.ok) return { ok: false, error: explainTelegramError(chat.status, chat.description) };
    const member = await call("getChatMember", input.token, { chat_id: input.channel, user_id: me.result.id }, fetcher);
    if (!member.ok) return { ok: false, error: explainTelegramError(member.status, member.description) };
    const title = String(chat.result.title ?? input.channel);
    // A group (with or without Topics): any member that may send messages can post.
    if (chat.result.type === "supergroup" || chat.result.type === "group") {
      const status = String(member.result.status);
      const canSend = status === "administrator" || status === "creator" || status === "member" || (status === "restricted" && member.result.can_send_messages === true);
      if (!canSend) return { ok: false, error: "The bot is not in this group. Add it to the group, then check again." };
      if (input.topicId && chat.result.is_forum !== true) return { ok: false, error: "This group does not have Topics switched on, so it has no topic to post in." };
      return { ok: true, title: input.topicId ? `${title} (topic ${input.topicId})` : title };
    }
    if (input.topicId) return { ok: false, error: "This is a channel, and channels have no topics. Remove the topic number, or use a group with Topics." };
    if (member.result.status !== "administrator" || member.result.can_post_messages !== true) return { ok: false, error: "The bot is in the channel but cannot post. Make it an admin with permission to post messages." };
    return { ok: true, title };
  } catch (error) {
    console.error("Telegram check failed", scrub(error instanceof Error ? error.message : String(error), input.token));
    return { ok: false, error: "Could not reach Telegram. Try again in a few minutes." };
  }
}
