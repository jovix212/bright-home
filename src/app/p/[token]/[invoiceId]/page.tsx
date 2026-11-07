import Link from "next/link";
import type { Metadata } from "next";
import { resolveParentToken, documentWindowStart } from "@/lib/parent-access";
import { loadParentRenderData } from "@/lib/render-invoice";
import { getTemplate } from "@/lib/templates/registry";
import { ParentPrintButton } from "./ParentPrintButton";
import { Unavailable } from "../Unavailable";

export const metadata: Metadata = { title: "Document", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function ParentDocument({ params }: { params: Promise<{ token: string; invoiceId: string }> }) {
  const { token, invoiceId } = await params;
  const resolved = await resolveParentToken(token);
  if (!resolved) return <Unavailable />;
  const data = await loadParentRenderData(resolved.org, invoiceId, resolved.access.phoneKey, documentWindowStart());
  if (!data) return <Unavailable />;
  const Template = getTemplate(data.templateKey).Component;
  return <div className="bh-print-area" style={{ background: "#eee", minHeight: "100vh", paddingBottom: 24 }}>
    <div className="bh-no-print parent-toolbar">
      <Link href={`/p/${token}`}>← All documents</Link>
      <ParentPrintButton />
    </div>
    <div className="parent-doc-frame">
      <div className="parent-doc-sheet">
        <Template org={data.org} invoice={data.invoice} mode={data.mode} />
      </div>
    </div>
  </div>;
}
