import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { appIdentity } from "@/lib/org";
import { PARENT_DOCUMENT_MONTHS, PARENT_LOOKUP_MINUTES } from "@/lib/parent-access";
import { ParentLookupForm } from "./ParentLookupForm";
import { FEATURES } from "@/config/features";
import { telegramDestinations } from "@/lib/announcements";

export const metadata: Metadata = { title: "Invoices and receipts", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** Public page for parents: one shared address (or QR code) for every family. */
export default async function ParentLookupPage() {
  const org = await prisma.orgSettings.findUnique({ where: { id: 1 } });
  const { appName, appInitials } = appIdentity(org ?? { name: "", appName: "", appInitials: "" });
  const open = Boolean(org?.parentPortalEnabled);
  const channels = FEATURES.announcements && org ? (await telegramDestinations()).filter(d => d.joinUrl) : [];
  return <main className="parent-shell parent-lookup">
    <header className="parent-header">
      {/* eslint-disable-next-line @next/next/no-img-element -- logos are stored as data URLs */}
      {org?.logoUrl ? <img src={org.logoUrl} alt="" className="parent-logo" /> : <span className="parent-initials">{appInitials}</span>}
      <div><p className="parent-org">{org?.name || appName}</p><h1>Invoices and receipts</h1></div>
    </header>
    <section className="parent-card parent-lookup-card">
      {open ? <>
        <p className="parent-lookup-intro">Enter the mobile number the centre has for you and one of your children&apos;s student IDs. You will see the invoices and receipts for all your children from the last {PARENT_DOCUMENT_MONTHS} months.</p>
        <ParentLookupForm />
      </> : <p className="parent-lookup-intro">Online invoices and receipts are not available right now. Please contact the centre.</p>}
    </section>
    {channels.length === 1 && <p className="parent-foot"><a href={channels[0].joinUrl} target="_blank" rel="noopener noreferrer">Join our Telegram channel</a> to hear when invoices are ready and other centre news.</p>}
    {channels.length > 1 && <p className="parent-foot">Join our Telegram channels for centre news. Join only the ones you want: {channels.map((c, i) => <span key={c.id}>{i > 0 && " · "}<a href={c.joinUrl} target="_blank" rel="noopener noreferrer">{c.id === "main" ? "Invoices and general news" : c.name}</a></span>)}</p>}
    {open && <p className="parent-foot">For your privacy the page closes after {PARENT_LOOKUP_MINUTES} minutes. Use this page again any time to look.</p>}
  </main>;
}
