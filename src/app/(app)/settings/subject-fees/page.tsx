import { requireAdmin } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { SettingsTabs } from "@/components/SettingsTabs";
import { BillingActionForm } from "@/components/BillingActionForm";
import { createSubject, createFeePlan, addFeeRate, setCatalogueActive } from "@/app/actions/fee-plans";
import { formatRM } from "@/lib/format";

const input = "w-full px-3 py-2 rounded-lg border border-border bg-[var(--surface)] text-sm";
export default async function SubjectFeesPage() {
  requireFeature("tuitionBilling"); await requireAdmin();
  const [subjects, plans] = await Promise.all([
    prisma.subject.findMany({ orderBy: { name: "asc" } }),
    prisma.feePlan.findMany({ include: { subject: true, rates: { orderBy: { effectiveMonth: "desc" } } }, orderBy: { label: "asc" } }),
  ]);
  return <><PageHeader title="Subject fees / Price tags" subtitle="Assign these tags to students. New effective prices never rewrite issued invoices." /><SettingsTabs />
    <div className="px-4 md:px-10 pb-12 max-w-5xl space-y-6">
      <div className="grid md:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-border bg-[var(--surface)] p-5 space-y-4"><h2 className="font-medium">Add subject</h2>
          <BillingActionForm action={createSubject} label="Add subject"><label className="block">Code<input name="code" required placeholder="BM" className={input} /></label><label className="block">Name<input name="name" required placeholder="Bahasa Melayu" className={input} /></label></BillingActionForm>
          {subjects.map(s => <div key={s.id} className="border-t border-border pt-3"><BillingActionForm action={setCatalogueActive} label={s.active ? "Archive subject" : "Reactivate subject"}><p>{s.code} · {s.name} {s.active ? "" : "(archived)"}</p><input type="hidden" name="id" value={s.id} /><input type="hidden" name="kind" value="subject" /><input type="hidden" name="active" value={String(!s.active)} /></BillingActionForm></div>)}
        </section>
        <section className="rounded-2xl border border-border bg-[var(--surface)] p-5"><h2 className="font-medium mb-4">Add price tag</h2>
          <BillingActionForm action={createFeePlan} label="Add price tag">
            <label className="block">Subject<select name="subjectId" required className={input}><option value="">Choose subject</option>{subjects.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label className="block">Code<input name="code" required placeholder="BM-F1" className={input} /></label>
            <label className="block">Label<input name="label" required placeholder="Bahasa Melayu · Form 1" className={input} /></label>
            <label className="block">School level<input name="level" required placeholder="Form 1" className={input} /></label>
            <label className="block">Mode (optional)<input name="mode" placeholder="Physical / Online" className={input} /></label>
          </BillingActionForm>
        </section>
      </div>
      {plans.map(p => <section key={p.id} className="rounded-2xl border border-border bg-[var(--surface)] p-5 space-y-4">
        <h2 className="font-medium">{p.label} {p.active ? "" : "(archived)"}</h2><p className="text-sm text-[var(--muted)]">{p.code} · {p.subject.name} · {p.level} {p.mode}</p>
        <div className="space-y-1">{p.rates.map(r => <p key={r.id} className="text-sm">From {r.effectiveMonth}: {formatRM(r.amount)} / month</p>)}{!p.rates.length && <p>No price yet. Add a rate before billing.</p>}</div>
        <BillingActionForm action={addFeeRate} label="Add effective price"><input type="hidden" name="feePlanId" value={p.id} /><div className="grid grid-cols-2 gap-3"><label>Effective month<input type="month" name="effectiveMonth" required className={input} /></label><label>Monthly price (RM)<input type="number" step="0.01" min="0" name="amount" required className={input} /></label></div></BillingActionForm>
        <BillingActionForm action={setCatalogueActive} label={p.active ? "Archive price tag" : "Reactivate price tag"}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="kind" value="plan" /><input type="hidden" name="active" value={String(!p.active)} /></BillingActionForm>
      </section>)}
    </div></>;
}
