import { notFound } from "next/navigation";
import { loadRenderData } from "@/lib/render-invoice";
import { getTemplate } from "@/lib/templates/registry";
import { PrintButton } from "./PrintButton";
import { formatRM } from "@/lib/format";

export default async function InvoicePrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await loadRenderData(id);
  if (!data) notFound();

  const Template = getTemplate(data.templateKey).Component;
  return (
    <div
      className="bh-print-area"
      style={{ background: "#eee", minHeight: "100vh", paddingBottom: "24px" }}
    >
      <div
        className="bh-no-print"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          background: "rgba(255,255,255,0.95)",
          backdropFilter: "blur(6px)",
          borderBottom: "1px solid #e4e4e7",
          padding: "10px 16px",
          display: "flex",
          gap: "8px",
          justifyContent: "center",
          marginBottom: "16px",
        }}
      >
        <PrintButton
          phone={data.invoice.parentPhone}
          docLabel={data.mode === "receipt" ? "Receipt" : "Invoice"}
          number={data.invoice.number}
          total={formatRM(data.invoice.total)}
          applied={data.mode !== "receipt" && (data.invoice.paidAmount ?? 0) > 0 ? formatRM(data.invoice.paidAmount!) : undefined}
          outstanding={data.invoice.outstandingAmount !== undefined ? formatRM(data.invoice.outstandingAmount) : undefined}
          parentName={data.invoice.parentName}
          studentName={data.invoice.studentName}
          orgName={data.org.name}
        />
      </div>
      <div style={{ display: "flex", justifyContent: "center" }}>
        <div style={{ background: "#fff", boxShadow: "0 2px 12px rgba(0,0,0,0.08)" }}>
          <Template org={data.org} invoice={data.invoice} mode={data.mode} />
        </div>
      </div>
    </div>
  );
}
