import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { appIdentity } from "@/lib/org";
import { FEATURES } from "@/config/features";
import { RegisterForm } from "./RegisterForm";

export const metadata: Metadata = { title: "Register a student", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** Public page: one shared address (or QR code) new parents use to send their child's details. */
export default async function RegisterPage() {
  const org = await prisma.orgSettings.findUnique({ where: { id: 1 } });
  const { appName, appInitials } = appIdentity(org ?? { name: "", appName: "", appInitials: "" });
  const open = FEATURES.students && Boolean(org?.registrationEnabled);
  return <main className="parent-shell parent-register">
    <header className="parent-header">
      {/* eslint-disable-next-line @next/next/no-img-element -- logos are stored as data URLs */}
      {org?.logoUrl ? <img src={org.logoUrl} alt="" className="parent-logo" /> : <span className="parent-initials">{appInitials}</span>}
      <div><p className="parent-org">{org?.name || appName}</p><h1>Register a student</h1></div>
    </header>
    <section className="parent-card parent-lookup-card">
      {open ? <>
        <p className="parent-lookup-intro">Fill in your child&apos;s details and yours. The centre checks each registration and will contact you to confirm the place, subjects and fees. Use the form again for each child.</p>
        <RegisterForm />
      </> : <p className="parent-lookup-intro">Online registration is not open right now. Please contact the centre.</p>}
    </section>
    {open && <p className="parent-foot">Your details go only to the centre&apos;s staff and are used to register and contact you about your child.</p>}
  </main>;
}
