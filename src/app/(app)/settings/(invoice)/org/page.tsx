import Image from "next/image";
import { requireAdmin } from "@/lib/auth";
import { updateOrgSettings } from "@/app/actions/settings";
import { OrgSettingsForm } from "./OrgSettingsForm";
import { getOrgSettings, appIdentity } from "@/lib/org";

export default async function OrgSettingsPage() {
  await requireAdmin();
  const org = await getOrgSettings();
  const identity = appIdentity(org);
  const hasLogo = org.logoUrl && org.logoUrl.length > 0;

  return (
    <OrgSettingsForm action={updateOrgSettings}>

      {/* ── Logo upload ── */}
      <Section title="Business logo">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5">
          <div
            className="shrink-0 rounded-xl border border-border bg-[var(--surface-soft)]
                        flex items-center justify-center overflow-hidden"
            style={{ width: 110, height: 80 }}
          >
            {hasLogo ? (
              <Image src={org.logoUrl} alt="Current logo" width={110} height={80} className="object-contain object-left" />
            ) : (
              <span className="px-2 text-center text-xs text-muted">No logo yet</span>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-3">
            <div>
              <p className="text-sm font-medium text-[var(--foreground)]">
                {hasLogo ? "Replace logo" : "Upload your logo"}
              </p>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                PNG, JPG, or SVG · Max 2 MB · Recommended: square (1:1)
              </p>
            </div>
            <input
              name="logo"
              type="file"
              accept="image/png,image/jpeg,image/svg+xml"
              className="block text-sm text-[var(--muted)]
                file:mr-3 file:px-4 file:py-2 file:rounded-lg file:border-0
                file:bg-[var(--brand)] file:text-white file:text-xs
                file:font-medium file:cursor-pointer hover:file:bg-[var(--brand-dark)] file:transition"
            />
            <p className="text-xs text-[var(--brand-dark)] bg-[var(--brand-soft)] rounded-lg px-3 py-2">
              ✓ Your logo renders exactly as uploaded on every invoice and receipt —
              the brand colour below does <strong>not</strong> affect it.
            </p>
          </div>
        </div>
      </Section>

      {/* ── Business details ── */}
      <Section title="Business details">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Business name"  name="name"    defaultValue={org.name} />
          <Field label="Tagline"        name="tagline" defaultValue={org.tagline} placeholder="e.g. Tuition for Standard 4 to Form 5" />
          <Field label="Phone"          name="phone"   defaultValue={org.phone} />
          <Field label="Email"          name="email"   type="email" defaultValue={org.email} />
        </div>
        <Field label="Address" name="address" defaultValue={org.address} />
      </Section>

      {/* ── App branding (sidebar) ── */}
      <Section
        title="App Branding"
        subtitle="Shown in the sidebar of this app. Leave blank to follow the business name above."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field
            label="App name"
            name="appName"
            defaultValue={org.appName}
            placeholder={identity.appName}
          />
          <Field
            label="Badge initials (max 2)"
            name="appInitials"
            defaultValue={org.appInitials}
            placeholder={identity.appInitials}
          />
        </div>
        <p className="text-xs text-[var(--muted)]">
          Currently showing{" "}
          <strong className="text-[var(--foreground)]">{identity.appInitials}</strong> /{" "}
          <strong className="text-[var(--foreground)]">{identity.appName}</strong> in the sidebar.
        </p>
      </Section>

      {/* ── Bank details ── */}
      <Section title="Bank details" subtitle='Shown on every invoice under "Payment Details".'>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Bank name"      name="bankName"          defaultValue={org.bankName} />
          <Field label="Account name"   name="bankAccountName"   defaultValue={org.bankAccountName} />
          <Field label="Account number" name="bankAccountNumber" defaultValue={org.bankAccountNumber} span2 />
        </div>
      </Section>

      {/* ── Invoice defaults ── */}
      <Section title="Invoice defaults" subtitle="Controls dashboard behaviour and invoice generation.">
        <div className="flex items-center gap-4">
          <div className="w-40">
            <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
              Attention window (days)
            </label>
            <input
              name="attentionDays"
              type="number"
              min="1"
              max="90"
              defaultValue={org.attentionDays}
              className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand
                         focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
            />
          </div>
          <p className="text-xs text-[var(--muted)] mt-5">
            &quot;Needs Attention&quot; on the dashboard shows sent invoices due within this many days.
          </p>
        </div>
      </Section>

      {/* ── Security & parent access ── */}
      <Section title="Security & Parent Access" subtitle="Sign-out after inactivity and whether the parents page is open.">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="idleLogoutMinutes" className="block text-xs font-medium text-[var(--muted)] mb-1.5">Sign out after inactivity (minutes)</label>
            <input id="idleLogoutMinutes" name="idleLogoutMinutes" type="number" min="0" max="480" defaultValue={org.idleLogoutMinutes}
              className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition" />
            <p className="text-xs text-[var(--muted)] mt-1.5">0 turns this off. A one-minute warning appears first.</p>
          </div>
          <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm">
            <input type="checkbox" name="parentPortalEnabled" value="on" defaultChecked={org.parentPortalEnabled} className="mt-1" />
            <span><span className="font-medium">Parents can view invoices and receipts online</span><span className="block text-xs text-[var(--muted)] mt-1">At /parents, with their mobile number and a student ID. When off, the page says it is not available.</span></span>
          </label>
          <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm sm:col-start-2">
            <input type="checkbox" name="registrationEnabled" value="on" defaultChecked={org.registrationEnabled} className="mt-1" />
            <span><span className="font-medium">New parents can register online</span><span className="block text-xs text-[var(--muted)] mt-1">At /register. Each registration waits under Students → Online registrations until staff approve or decline it. When off, the page says it is not open.</span></span>
          </label>
        </div>
      </Section>

      {/* ── Brand colour ── */}
      <Section title="Brand Colour" subtitle="Used for invoice table header, divider lines, and accents. Your logo is not affected.">
        <div className="flex items-center gap-4">
          <input
            name="primaryColor"
            type="color"
            defaultValue={org.primaryColor}
            className="h-10 w-20 rounded-lg cursor-pointer border border-border p-0.5"
          />
          <span className="font-mono text-sm text-[var(--muted)]">{org.primaryColor}</span>
        </div>
      </Section>

    </OrgSettingsForm>
  );
}

/* ── Section card ── */
function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="ops-card p-6">
      <div className="ops-form-section">
        <div className="ops-form-section-head">
          <h3>{title}</h3>
          {subtitle && <p className="ops-note">{subtitle}</p>}
        </div>
        <div className="min-w-0 space-y-4">{children}</div>
      </div>
    </section>
  );
}

/* ── Form field ── */
function Field({
  label,
  name,
  defaultValue,
  type = "text",
  placeholder,
  span2,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  type?: string;
  placeholder?: string;
  span2?: boolean;
}) {
  return (
    <div className={span2 ? "sm:col-span-2" : ""}>
      <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">{label}</label>
      <input
        type={type}
        name={name}
        defaultValue={defaultValue ?? ""}
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand
                   focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
      />
    </div>
  );
}
