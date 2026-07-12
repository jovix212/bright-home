import { revalidatePath } from "next/cache";
import { listTemplates } from "@/lib/templates/registry";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { setFlash } from "@/lib/flash";
import { getOrgSettings } from "@/lib/org";

async function setDefaultTemplate(formData: FormData) {
  "use server";
  await requireAdmin();
  const key = String(formData.get("templateKey") ?? "").trim();
  if (!key) return;
  await prisma.orgSettings.update({ where: { id: 1 }, data: { defaultTemplate: key } });
  await setFlash("Default template updated");
  revalidatePath("/settings/templates");
}

export default async function TemplatesPage() {
  await requireAdmin();
  const templates = listTemplates();
  const org = await getOrgSettings();

  return (
    <div className="max-w-2xl space-y-4">
      <p className="text-sm text-[var(--muted)]">
        Choose the default template used for all new invoices. You can override this per invoice.
      </p>
      <div className="grid gap-3">
        {templates.map((t) => {
          const active = org.defaultTemplate === t.key;
          return (
            <div
              key={t.key}
              className={`rounded-2xl border-2 p-5 flex items-start gap-4 bg-[var(--surface)] ${
                active ? "border-brand" : "border-border"
              }`}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--foreground)]">{t.name}</span>
                  {active && (
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] bg-[var(--brand)] text-white font-medium">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--muted)] mt-0.5">{t.description}</p>
              </div>
              {!active && (
                <form action={setDefaultTemplate}>
                  <input type="hidden" name="templateKey" value={t.key} />
                  <button className="px-3 py-1.5 text-xs rounded-lg border border-border hover:bg-[var(--surface-soft)] text-[var(--muted)] transition">
                    Set as default
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-[var(--muted-soft)] pt-2">
        More templates will be added in future updates. Each template produces print-ready A4 PDF output.
      </p>
    </div>
  );
}
