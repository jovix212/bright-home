import type { TemplateDefinition, TemplateRenderProps } from "./types";
import { formatRM, formatDate, formatBillingMonth } from "@/lib/format";

// Bright Home Classic — 2026-modern A4 print-ready template.
// Design inspired by Open Design output: warm tones, dark table header, large doc title.
// INVOICE mode: bank details grid, payment instructions, sub-total row.
// RECEIPT mode: PAID stamp, green "received" confirmation, bank details hidden.
// Logo renders as uploaded image (no colour tinting). Falls back to detailed sheep SVG.

function BrightHomeClassic({ org, invoice, mode }: TemplateRenderProps) {
  const isReceipt = mode === "receipt";
  const hasAppliedPayment = !isReceipt && (invoice.paidAmount ?? 0) > 0;

  // Design tokens — accent follows org brand colour; structure colours are fixed
  const accent   = org.primaryColor;
  const accentLt = hexToLightBg(org.primaryColor); // ~10% tinted bg
  const fg       = "#1a2926";
  const bodyCol  = "#43504d";
  const muted    = "#7a8e8a";
  const border   = "#dde6e2";
  const borderMd = "#b6cdc6";
  const paidClr  = "#1a8f50";

  const monthStr = formatBillingMonth(invoice.billingMonth, invoice.issueDate);

  return (
    <div
      style={{
        width: "210mm",
        minHeight: "297mm",
        background: "#ffffff",
        padding: "13mm 15mm 16mm",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
        color: fg,
        boxSizing: "border-box",
        position: "relative",
      }}
    >
      {/* ── PAID stamp (receipt only) ── */}
      {isReceipt && (
        <div
          style={{
            position: "absolute",
            top: "52%",
            left: "50%",
            transform: "translate(-50%, -50%) rotate(-18deg)",
            fontSize: "72px",
            fontWeight: 900,
            letterSpacing: "0.07em",
            color: paidClr,
            border: `6px solid ${paidClr}`,
            padding: "8px 22px",
            borderRadius: "8px",
            opacity: 0.13,
            pointerEvents: "none",
            userSelect: "none",
            zIndex: 5,
          }}
        >
          PAID
        </div>
      )}

      {/* ── Header ── */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          paddingBottom: "14px",
          borderBottom: `2.5px solid ${accent}`,
          marginBottom: "16px",
          gap: "12px",
        }}
      >
        {/* Logo + business name */}
        <div style={{ display: "flex", alignItems: "center", gap: "11px" }}>
          <LogoBlock logoUrl={org.logoUrl} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                fontSize: "15.5px",
                fontWeight: 800,
                color: fg,
                lineHeight: 1.2,
                letterSpacing: "-0.015em",
              }}
            >
              {org.name}
            </div>
            {org.tagline && (
              <div
                style={{
                  fontSize: "9.5px",
                  color: muted,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  marginTop: "3px",
                }}
              >
                {org.tagline}
              </div>
            )}
          </div>
        </div>

        {/* Contact info — right side with SVG icons */}
        <div
          style={{
            textAlign: "right",
            fontSize: "11px",
            color: bodyCol,
            lineHeight: 1.8,
          }}
        >
          <ContactRow icon="phone" accent={accent}>{org.phone}</ContactRow>
          <ContactRow icon="email" accent={accent}>{org.email}</ContactRow>
          <ContactRow icon="location" accent={accent}>{org.address}</ContactRow>
        </div>
      </header>

      {/* ── Doc title + meta ── */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: "16px",
        }}
      >
        <div
          style={{
            fontSize: "30px",
            fontWeight: 900,
            letterSpacing: "0.07em",
            color: accent,
          }}
        >
          {isReceipt ? "RECEIPT" : "INVOICE"}
        </div>

        <div style={{ textAlign: "right", fontSize: "12px", lineHeight: 1.9 }}>
          <MetaRow label="No." value={String(invoice.number)} fg={fg} muted={muted} />
          <MetaRow label="Date" value={formatDate(invoice.issueDate)} fg={fg} muted={muted} />
          {isReceipt && invoice.paidAt && (
            <MetaRow label="Paid On" value={formatDate(invoice.paidAt)} fg={paidClr} muted={muted} />
          )}
        </div>
      </div>

      {/* ── Bill-to block ── */}
      <div
        style={{
          display: "flex",
          background: accentLt,
          borderLeft: `3px solid ${accent}`,
          borderRadius: "0 5px 5px 0",
          padding: "11px 14px",
          marginBottom: "18px",
        }}
      >
        <div>
          <div
            style={{
              fontSize: "9px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.1em",
              color: accent,
              marginBottom: "6px",
            }}
          >
            {isReceipt ? "Received From" : "Billed To"}
          </div>
          <div
            style={{
              fontSize: "14px",
              fontWeight: 700,
              color: fg,
              marginBottom: "4px",
            }}
          >
            {invoice.parentName}
          </div>

          <BillRow label="Child" value={invoice.studentName} muted={muted} bodyCol={bodyCol} />
          <BillRow label="Month" value={monthStr} muted={muted} bodyCol={bodyCol} />
          {invoice.parentPhone && (
            <BillRow label="Phone" value={invoice.parentPhone} muted={muted} bodyCol={bodyCol} />
          )}
        </div>
      </div>

      {/* ── Items table ── */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
        <thead>
          <tr style={{ background: fg }}>
            <Th style={{ width: "46%" }}>Description</Th>
            <Th style={{ width: "18%", textAlign: "right" }}>Price (RM)</Th>
            <Th style={{ width: "10%", textAlign: "center" }}>Qty</Th>
            <Th style={{ width: "18%", textAlign: "right" }}>Amount (RM)</Th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, idx) => (
            <tr
              key={idx}
              style={{
                borderBottom: `1px solid ${border}`,
                background: idx % 2 === 0 ? "#ffffff" : "#f8faf9",
              }}
            >
              <td style={tdBase(bodyCol)}>{item.description}</td>
              <td style={{ ...tdBase(bodyCol), textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                {item.unitPriceLabel ? item.unitPriceLabel : formatRM(item.unitPrice)}
              </td>
              <td style={{ ...tdBase(bodyCol), textAlign: "center" }}>{item.quantity}</td>
              <td style={{ ...tdBase(bodyCol), textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                {formatRM(item.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* ── Totals ── */}
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "18px" }}>
        <div
          style={{
            width: "238px",
            borderTop: `1.5px solid ${borderMd}`,
            paddingTop: "2px",
          }}
        >
          {/* Sub-total row (invoice only) */}
          {!isReceipt && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "6px 0",
                fontSize: "12px",
                borderBottom: `1px solid ${border}`,
              }}
            >
              <span style={{ color: muted, fontWeight: 500 }}>Sub Total</span>
              <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700, color: fg }}>
                {formatRM(invoice.total)}
              </span>
            </div>
          )}
          {/* Amount paid row (receipt only) */}
          {isReceipt && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "6px 0",
                fontSize: "12px",
                borderBottom: `1px solid ${border}`,
                color: paidClr,
              }}
            >
              <span style={{ fontWeight: 500 }}>Amount Paid</span>
              <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>
                {formatRM(invoice.total)}
              </span>
            </div>
          )}
          {hasAppliedPayment && <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", fontSize: "12px", borderBottom: `1px solid ${border}`, color: bodyCol }}><span>Less: payments / credit applied</span><span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>− {formatRM(invoice.paidAmount!)}</span></div>}
          {/* Grand total / remaining amount */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: "9px",
              paddingBottom: "6px",
            }}
          >
            <span style={{ fontSize: "13.5px", fontWeight: 800, color: fg }}>{hasAppliedPayment ? "Amount due" : "Total"}</span>
            <span
              style={{
                fontSize: "16px",
                fontWeight: 900,
                color: accent,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {formatRM(hasAppliedPayment ? invoice.outstandingAmount ?? Math.max(0, invoice.total - invoice.paidAmount!) : invoice.total)}
            </span>
          </div>
        </div>
      </div>

      {/* ── Payment / bank details ── */}
      <div
        style={{
          border: `1px solid ${border}`,
          borderRadius: "6px",
          padding: "12px 14px",
          marginBottom: "16px",
          background: "#f8faf9",
        }}
      >
        <div
          style={{
            fontSize: "9px",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.1em",
            color: muted,
            marginBottom: "10px",
          }}
        >
          {isReceipt ? "Payment Confirmation" : "Payment Instructions"}
        </div>

        {!isReceipt ? (
          /* Bank grid — invoice mode */
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "112px 1fr",
              gap: "4px 12px",
              fontSize: "11.5px",
            }}
          >
            <span style={{ color: muted, fontWeight: 500 }}>Bank</span>
            <span style={{ color: fg, fontWeight: 700 }}>{org.bankName}</span>
            <span style={{ color: muted, fontWeight: 500 }}>Account Name</span>
            <span style={{ color: fg, fontWeight: 700 }}>{org.bankAccountName}</span>
            <span style={{ color: muted, fontWeight: 500 }}>Account No.</span>
            <span style={{ color: fg, fontWeight: 700 }}>{org.bankAccountNumber}</span>
            <span style={{ color: muted, fontWeight: 500 }}>Reference</span>
            <span style={{ color: fg, fontWeight: 700 }}>
              {invoice.studentName} · {monthStr}
            </span>
          </div>
        ) : (
          /* Payment received — receipt mode */
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              fontSize: "13px",
              fontWeight: 700,
              color: paidClr,
            }}
          >
            <div
              style={{
                width: "24px",
                height: "24px",
                background: paidClr,
                color: "white",
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "13px",
                flexShrink: 0,
              }}
            >
              ✓
            </div>
            Payment received in full. Thank you.
          </div>
        )}
      </div>

      {/* ── Notes ── */}
      {invoice.notes ? (
        <div
          style={{
            fontSize: "10.5px",
            color: muted,
            marginBottom: "16px",
            fontStyle: "italic",
          }}
        >
          Note: {invoice.notes}
        </div>
      ) : !isReceipt ? (
        <div
          style={{
            fontSize: "10.5px",
            color: muted,
            marginBottom: "16px",
            fontStyle: "italic",
          }}
        >
          Please complete payment within {org.paymentTermDays} days of receiving this invoice. For enquiries,
          contact us at {org.phone}.
        </div>
      ) : null}

      {/* ── Footer ── */}
      <div
        style={{
          borderTop: `1px solid ${border}`,
          paddingTop: "12px",
          textAlign: "center",
          fontSize: "10px",
          color: muted,
          lineHeight: 1.75,
        }}
      >
        <div>Thank you for entrusting us with the care of your little one.</div>
        <div style={{ marginTop: "3px" }}>
          {org.name} · {org.address} · {org.email}
        </div>
      </div>
    </div>
  );
}

// ─── Style helpers ────────────────────────────────────────────────────────────

function tdBase(color: string): React.CSSProperties {
  return { padding: "9px 10px", color, verticalAlign: "middle" };
}

function Th({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <th
      style={{
        padding: "9px 10px",
        textAlign: "left",
        fontSize: "10px",
        fontWeight: 700,
        letterSpacing: "0.07em",
        textTransform: "uppercase",
        color: "white",
        ...style,
      }}
    >
      {children}
    </th>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function MetaRow({
  label,
  value,
  fg,
  muted,
}: {
  label: string;
  value: string;
  fg: string;
  muted: string;
}) {
  return (
    <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "10px" }}>
      <span style={{ color: muted, fontSize: "10.5px", minWidth: "52px", textAlign: "right" }}>
        {label}
      </span>
      <span style={{ fontWeight: 700, color: fg, minWidth: "120px" }}>{value}</span>
    </div>
  );
}

function BillRow({
  label,
  value,
  muted,
  bodyCol,
}: {
  label: string;
  value: string;
  muted: string;
  bodyCol: string;
}) {
  return (
    <div style={{ display: "flex", gap: "6px", fontSize: "11.5px", color: bodyCol, lineHeight: 1.7 }}>
      <span style={{ color: muted, fontSize: "10.5px", minWidth: "70px" }}>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function ContactRow({
  icon,
  accent,
  children,
}: {
  icon: "phone" | "email" | "location";
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "5px" }}>
      <span style={{ color: accent, flexShrink: 0, display: "flex", alignItems: "center" }}>
        {icon === "phone" && (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013 5.18 2 2 0 015 3h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L9.09 10.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" />
          </svg>
        )}
        {icon === "email" && (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
            <polyline points="22,6 12,13 2,6" />
          </svg>
        )}
        {icon === "location" && (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
        )}
      </span>
      {children}
    </div>
  );
}

// ─── Logo block ───────────────────────────────────────────────────────────────

function LogoBlock({ logoUrl }: { logoUrl: string }) {
  if (logoUrl && logoUrl.length > 0) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt="Logo"
        style={{
          width: "110px",
          height: "80px",
          objectFit: "contain",
          objectPosition: "left center",
          flexShrink: 0,
        }}
      />
    );
  }
  // Detailed sheep mascot — matches Open Design output anatomy
  return (
    <svg
      width="66"
      height="74"
      viewBox="0 0 66 74"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Sheep mascot placeholder logo"
      style={{ flexShrink: 0 }}
    >
      {/* Legs */}
      <rect x="20" y="52" width="8"  height="17" rx="4" fill="#5c4a3a" />
      <rect x="38" y="52" width="8"  height="17" rx="4" fill="#5c4a3a" />
      {/* Fluffy body */}
      <circle cx="33" cy="43" r="18" fill="#edead9" />
      <circle cx="19" cy="45" r="14" fill="#edead9" />
      <circle cx="47" cy="45" r="14" fill="#edead9" />
      <circle cx="26" cy="34" r="13" fill="#edead9" />
      <circle cx="40" cy="34" r="13" fill="#edead9" />
      <circle cx="33" cy="28" r="12" fill="#edead9" />
      {/* Head */}
      <circle cx="33" cy="21" r="12" fill="#d1c8b5" />
      {/* Ears */}
      <ellipse cx="22" cy="15" rx="5"   ry="7.5" fill="#d1c8b5" transform="rotate(-14 22 15)" />
      <ellipse cx="44" cy="15" rx="5"   ry="7.5" fill="#d1c8b5" transform="rotate(14 44 15)" />
      <ellipse cx="22" cy="15" rx="2.8" ry="4.8" fill="#e8a0aa" transform="rotate(-14 22 15)" />
      <ellipse cx="44" cy="15" rx="2.8" ry="4.8" fill="#e8a0aa" transform="rotate(14 44 15)" />
      {/* Eyes */}
      <circle cx="28.5" cy="19.5" r="2.4" fill="#2a2018" />
      <circle cx="37.5" cy="19.5" r="2.4" fill="#2a2018" />
      <circle cx="29.3" cy="18.6" r="0.85" fill="white" />
      <circle cx="38.3" cy="18.6" r="0.85" fill="white" />
      {/* Nose + smile */}
      <ellipse cx="33" cy="24.5" rx="3" ry="2.2" fill="#c08888" />
      <path d="M 30 27 Q 33 29.5 36 27" stroke="#2a2018" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      {/* Wool texture dots */}
      <circle cx="26" cy="38" r="1.5" fill="rgba(0,0,0,.06)" />
      <circle cx="33" cy="35" r="1.5" fill="rgba(0,0,0,.06)" />
      <circle cx="40" cy="38" r="1.5" fill="rgba(0,0,0,.06)" />
      <circle cx="22" cy="44" r="1.5" fill="rgba(0,0,0,.06)" />
      <circle cx="44" cy="44" r="1.5" fill="rgba(0,0,0,.06)" />
    </svg>
  );
}

// ─── Utility: derive a very light tint from a hex colour ─────────────────────
// Blends the accent with white at ~10% opacity — used for the bill-to background.
// Falls back to a neutral light tint if the colour can't be parsed.

function hexToLightBg(hex: string): string {
  try {
    const h = hex.replace("#", "");
    if (h.length !== 6) return "#eaf2ef";
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    // Mix 10% accent + 90% white
    const lr = Math.round(r * 0.1 + 255 * 0.9);
    const lg = Math.round(g * 0.1 + 255 * 0.9);
    const lb = Math.round(b * 0.1 + 255 * 0.9);
    return `rgb(${lr},${lg},${lb})`;
  } catch {
    return "#eaf2ef";
  }
}

export const brightHomeClassic: TemplateDefinition = {
  // `key` is persisted on every Invoice.templateKey and OrgSettings.defaultTemplate
  // — do not rename it. The display `name` is what users see, so it stays neutral.
  key: "brighthome-classic",
  name: "Classic",
  description:
    "Modern 2026 A4 layout. Dark table header, large doc title, accent bill-to block. Invoice shows bank grid; Receipt shows PAID stamp and payment confirmation.",
  Component: BrightHomeClassic,
};
