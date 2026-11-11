import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { telegramSetup, MONTHLY } from "@/lib/announcements";
import { monthLabel } from "@/lib/telegram";
import { ComposeAnnouncement, RetryAnnouncement } from "./AnnouncementControls";

const when = (d: Date) => new Intl.DateTimeFormat("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(d).replace("Sept", "Sep");
const STATUS: Record<string, { label: string; tone: string }> = {
  SENT: { label: "Posted", tone: "success" }, FAILED: { label: "Not posted", tone: "danger" }, SENDING: { label: "Sending", tone: "info" },
};

export default async function AnnouncementsPage() {
  const user = await requirePermission("announcement.send");
  const [setup, posts] = await Promise.all([
    telegramSetup(),
    prisma.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  return <>
    <PageHeader wide title="Announcements" subtitle="Post to the centre's Telegram channel. Everyone who joined sees each post, so keep names and amounts out." />
    <div className="ops-page space-y-5">
      {!setup.ready && <div className="ops-banner" data-tone="warning">
        <span className="text-sm">Telegram is not set up yet{setup.hasToken ? ": add the channel" : ": the bot token and channel are needed"}.</span>
        {user.role === "OWNER" && <Link href="/settings/telegram" className="ops-link text-sm">Open Telegram settings</Link>}
      </div>}
      <ComposeAnnouncement ready={setup.ready} />
      <section className="ops-card overflow-hidden">
        <h2 className="ops-card-title">Posted<span className="ops-note">Latest {posts.length ? Math.min(posts.length, 50) : 0}</span></h2>
        {posts.length === 0 ? <p className="ops-empty text-sm">Nothing posted yet.</p> : (
          <div className="ops-scroll"><table className="ops-table ops-table-stack">
            <thead><tr><th>When</th><th>Message</th><th>By</th><th>Status</th></tr></thead>
            <tbody>{posts.map(post => {
              const status = STATUS[post.status] ?? STATUS.SENDING;
              return <tr key={post.id}>
                <td className="whitespace-nowrap">{when(post.sentAt ?? post.createdAt)}</td>
                <td className="min-w-0">
                  {post.kind === MONTHLY && <span className="ops-pill mb-1" data-tone="brand">Invoices · {monthLabel(post.billingMonth ?? "")}</span>}
                  <p className="text-sm whitespace-pre-wrap break-words max-w-xl">{post.text}</p>
                  {post.error && <p className="mt-1 text-xs text-[var(--danger)]">{post.error}</p>}
                </td>
                <td>{post.sentByName}</td>
                <td><div className="flex flex-wrap items-center gap-2">
                  <span className="ops-pill" data-tone={status.tone}>{status.label}</span>
                  {post.status !== "SENT" && <RetryAnnouncement id={post.id} />}
                </div></td>
              </tr>;
            })}</tbody>
          </table></div>
        )}
      </section>
    </div>
  </>;
}
