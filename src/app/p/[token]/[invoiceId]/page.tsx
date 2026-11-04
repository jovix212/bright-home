import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { resolveParentToken, documentWindowStart } from "@/lib/parent-access";
import { buildRenderData } from "@/lib/render-invoice";
import { getTemplate } from "@/lib/templates/registry";
import { ParentPrintButton } from "./ParentPrintButton";
import { Unavailable } from "../Unavailable";

export const metadata: Metadata = { title: "Document", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function ParentDocument({ params }: { params: Promise<{ token: string; invoiceId: string }> }) {
  const { token, invoiceId } = await params;
  const resolved = await resolveParentToken(token);
  if (!resolved) return <Unavailable />;
  const inv = await prisma.invoice.findFirst({
    where: { id: invoiceId, status: { not: "DRAFT" }, issueDate: { gte: documentWindowStart() }, student: { phoneKey: resolved.access.phoneKey } },
    include: { student: true, items: { orderBy: { sortOrder: "asc" } }, allocations: true },
  });
  if (!inv) return <Unavailable />;
  const data = buildRenderData(resolved.org, inv);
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
