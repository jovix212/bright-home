import Image from "next/image";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { setFlash } from "@/lib/flash";
import { getOrgSettings, appIdentity } from "@/lib/org";

async function saveOrgSettings(formData: FormData) {
  "use server";
  // Bank details printed on invoices/receipts live here — owner only.
  await requireAdmin();

  const logoFile = formData.get("logo") as File | null;
  let logoUrl: string | undefined;

  if (logoFile && logoFile.size > 0) {
    const buffer = Buffer.from(await logoFile.arrayBuffer());
    const mime = logoFile.type || "image/png";
    logoUrl = `data:${mime};base64,${buffer.toString("base64")}`;
  }

  await prisma.orgSettings.update({
    where: { id: 1 },
    data: {
      name:              String(formData.get("name")              ?? "").trim() || undefined,
      tagline:           String(formData.get("tagline")           ?? "").trim() || undefined,
      phone:             String(formData.get("phone")             ?? "").trim() || undefined,
      email:             String(formData.get("email")             ?? "").trim() || undefined,
      address:           String(formData.get("address")           ?? "").trim() || undefined,
      bankName:          String(formData.get("bankName")          ?? "").trim() || undefined,
      bankAccountName:   String(formData.get("bankAccountName")   ?? "").trim() || undefined,
      bankAccountNumber: String(formData.get("bankAccountNumber") ?? "").trim() || undefined,
      // Blank is meaningful here: it re-enables the fallback to `name`.
      appName:           String(formData.get("appName")           ?? "").trim(),
      appInitials:       String(formData.get("appInitials")       ?? "").trim().slice(0, 2),
      primaryColor:      String(formData.get("primaryColor")      ?? "#2EBFA5"),
      attentionDays:     Number(formData.get("attentionDays"))    || 7,
      ...(logoUrl ? { logoUrl } : {}),
    },
  });

  await setFlash("Organisation settings saved");
  // "layout" scope — the sidebar reads these values from the app layout, so a
  // page-scoped revalidate would leave the old name showing until a full reload.
  revalidatePath("/", "layout");
}

export default async function OrgSettingsPage() {
  await requireAdmin();
  const org = await getOrgSettings();
  const identity = appIdentity(org);
  const hasLogo = org.logoUrl && org.logoUrl.length > 0;

  return (
    <form action={saveOrgSettings} className="space-y-5 max-w-2xl">

      {/* ── Logo upload ── */}
      <Section title="Business Logo">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5">
          <div
            className="shrink-0 rounded-xl border border-border bg-[var(--surface-soft)]
                        flex items-center justify-center overflow-hidden"
            style={{ width: 110, height: 80 }}
          >
            {hasLogo ? (
              <Image src={org.logoUrl} alt="Current logo" width={110} height={80} className="object-contain object-left" />
            ) : (
              <span className="text-4xl">🐑</span>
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
      <Section title="Business Details">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Business name"  name="name"    defaultValue={org.name} />
          <Field label="Tagline"        name="tagline" defaultValue={org.tagline} placeholder="e.g. Daycare Center" />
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
      <Section title="Bank Details" subtitle='Shown on every invoice under "Payment Details".'>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Bank name"      name="bankName"          defaultValue={org.bankName} />
          <Field label="Account name"   name="bankAccountName"   defaultValue={org.bankAccountName} />
          <Field label="Account number" name="bankAccountNumber" defaultValue={org.bankAccountNumber} span2 />
        </div>
      </Section>

      {/* ── Invoice defaults ── */}
      <Section title="Invoice Defaults" subtitle="Controls dashboard behaviour and invoice generation.">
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
            "Needs Attention" on the dashboard shows sent invoices due within this many days.
          </p>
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

      <button
        type="submit"
        className="px-5 py-2.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition"
      >
        Save all settings
      </button>
    </form>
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
    <section className="rounded-2xl border border-border bg-[var(--surface)] p-6 space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-[var(--foreground)]">{title}</h2>
        {subtitle && <p className="text-xs text-[var(--muted)] mt-0.5">{subtitle}</p>}
      </div>
      {children}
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
