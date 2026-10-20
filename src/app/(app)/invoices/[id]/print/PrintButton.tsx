"use client";

export function PrintButton({ phone, docLabel, number, total, applied, outstanding, parentName, studentName, orgName }: {
  phone?: string;
  docLabel?: string;
  number?: number;
  total?: string;
  applied?: string;
  outstanding?: string;
  parentName?: string;
  studentName?: string;
  orgName?: string;
}) {
  function handleWhatsApp() {
    if (!phone) return;
    const intl = phone.replace(/\D/g, "");
    const wa = intl.startsWith("0") ? `60${intl.slice(1)}` : intl;
    const signOff = orgName?.trim() ? `\n\nThank you,\n${orgName.trim()}` : "\n\nThank you";
    const msg = encodeURIComponent(
      `Hi ${parentName ?? ""},\n\nPlease find attached your ${docLabel ?? "Invoice"} #${number} for ${studentName ?? ""}.\nTotal: ${total}${applied ? `\nPayments / credit applied: ${applied}\nAmount due: ${outstanding}` : ""}${signOff}`
    );
    window.open(`https://wa.me/${wa}?text=${msg}`, "_blank");
  }

  return (
    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
      {/* Step 1: Save as PDF */}
      <button
        onClick={() => window.print()}
        style={{
          padding: "8px 16px",
          fontSize: "13px",
          background: "#18181b",
          color: "#fff",
          border: "none",
          borderRadius: "6px",
          cursor: "pointer",
          fontWeight: 500,
        }}
      >
        ① Save as PDF
      </button>

      {/* Step 2: Open WhatsApp */}
      {phone && (
        <button
          onClick={handleWhatsApp}
          style={{
            padding: "8px 16px",
            fontSize: "13px",
            background: "#16a34a",
            color: "#fff",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
            fontWeight: 500,
          }}
        >
          ② Open WhatsApp
        </button>
      )}

      <span style={{ fontSize: "11px", color: "#888" }}>
        Save PDF first, then attach it in WhatsApp.
      </span>
    </div>
  );
}
