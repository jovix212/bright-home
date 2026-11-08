import { requireAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { SettingsNavigation } from "@/components/SettingsNavigation";
import { telegramSetup } from "@/lib/announcements";
import { requestOrigin } from "@/lib/request-origin";
import { DEFAULT_MONTHLY_MESSAGE } from "@/lib/telegram";
import { TelegramSettingsForm } from "./TelegramSettingsForm";

export default async function TelegramSettingsPage() {
  await requireAdmin();
  const setup = await telegramSetup();
  const origin = await requestOrigin();
  return <>
    <PageHeader wide title="Telegram" subtitle="Post announcements to the centre's Telegram channel. Parents join the channel; posts never include names or amounts." />
    <SettingsNavigation />
    <div className="ops-page space-y-5">
      <div className="ops-banner" data-tone={setup.hasToken ? undefined : "warning"}>
        <span className="ops-pill" data-tone={setup.hasToken ? "success" : "warning"}>{setup.hasToken ? "Bot token set" : "No bot yet"}</span>
        <span className="text-sm">{setup.hasToken
          ? "The bot's token is stored on the server. Use Check connection to confirm it can post; renew it with @BotFather if it is ever shared."
          : "Your developer adds the bot's token (TELEGRAM_BOT_TOKEN) to the server. It is never typed into this page."}</span>
      </div>
      <TelegramSettingsForm
        initial={{ channel: setup.channel, inviteLink: setup.inviteLink, autoMonthly: setup.autoMonthly, template: setup.template }}
        hasToken={setup.hasToken} centre={setup.centre} parentsLink={`${origin}/parents`} defaultTemplate={DEFAULT_MONTHLY_MESSAGE} />
      <details className="ops-card p-5">
        <summary className="cursor-pointer text-base font-semibold">How to set up the channel</summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
          <li>In Telegram, open <strong>@BotFather</strong>, send <code>/newbot</code> and follow the steps. Keep the token it gives you private and send it to your developer.</li>
          <li>Create a new <strong>channel</strong> for parents. A private channel is best; share its invite link with parents.</li>
          <li>Open the channel&apos;s admins, add your bot, and allow it to <strong>post messages</strong>.</li>
          <li>Enter the channel above (its @name, or the -100… id for a private channel), then press <strong>Check connection</strong>.</li>
        </ol>
      </details>
    </div>
  </>;
}
