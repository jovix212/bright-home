"use client";

import { useState } from "react";
import { OutreachForm } from "../OutreachForm";
import { StatusSelect } from "../StatusSelect";
import { DeleteOutreachButton } from "./DeleteOutreachButton";
import { CreatorChip, type CreatorBadge } from "@/components/CreatorChip";
import { formatDateShort } from "@/lib/format";
import { outreachStatusLabel, outreachStatusStyle } from "@/lib/outreach";
import type { deleteOutreach, updateOutreach } from "@/app/actions/outreach";

interface AuditLogEntry {
  id: string;
  oldStatus: string;
  newStatus: string;
  changedById: string | null;
  createdAt: string;
}

interface OutreachDetailClientProps {
  record: {
    id: string;
    businessName: string;
    contactName: string | null;
    phone: string;
    email: string;
    website: string | null;
    sector: string;
    source: string;
    status: string;
    remarks: string | null;
    date: string;
    contactedById: string | null;
    createdById: string | null;
    updatedById: string | null;
    createdAt: string;
    updatedAt: string;
  };
  sectors: string[];
  contactMethods: string[];
  creators: [string, CreatorBadge][];
  auditLogs: AuditLogEntry[];
  canEdit: boolean;
  canDelete: boolean;
  updateAction: typeof updateOutreach;
  deleteAction: typeof deleteOutreach;
}

export function OutreachDetailClient({
  record,
  sectors,
  contactMethods,
  creators,
  auditLogs,
  canEdit,
  canDelete,
  updateAction,
  deleteAction,
}: OutreachDetailClientProps) {
  const [editing, setEditing] = useState(false);
  const creatorMap = new Map(creators);
  const lastUpdaterId = record.updatedById ?? record.contactedById;

  return (
    <>
      <div className="px-4 md:px-10 pt-10 pb-6">
        <div className="max-w-5xl mx-auto flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-[28px] font-semibold text-[var(--foreground)] tracking-[-0.02em] leading-tight">
              {record.businessName}
            </h1>
            <p className="text-sm text-[var(--muted)] mt-1.5">
              {record.sector} · {record.source} · {formatDateShort(record.date)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!editing ? (
              <>
                {canEdit && (
                  <button
                    onClick={() => setEditing(true)}
                    className="px-3 py-2 rounded-lg text-sm font-medium text-white bg-[var(--brand)] hover:bg-[var(--brand-dark)] transition"
                  >
                    Edit
                  </button>
                )}
                {canDelete && <DeleteOutreachButton id={record.id} action={deleteAction} />}
              </>
            ) : (
              <button
                onClick={() => setEditing(false)}
                className="px-3 py-2 rounded-lg text-sm text-[var(--muted)] border border-border bg-[var(--surface)] transition"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="px-4 pb-12 md:px-10">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
          <div className="space-y-4">
            {lastUpdaterId && (
              <div className="rounded-xl border border-border bg-[var(--surface)] px-4 py-3 flex items-center justify-between text-xs text-[var(--muted)]">
                <span className="flex items-center gap-2">
                  <span className="text-[var(--muted-soft)]">Last updated by</span>
                  <CreatorChip user={creatorMap.get(lastUpdaterId)} prefix="" />
                </span>
                <span className="text-[var(--muted-soft)]">{formatDateShort(record.updatedAt)}</span>
              </div>
            )}

            {!editing && (
              <div className="rounded-2xl border border-border bg-[var(--surface)] divide-y divide-[var(--border)]">
                <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <span className="text-xs text-[var(--muted-soft)] font-medium uppercase tracking-wider shrink-0">Status</span>
                  <StatusSelect id={record.id} status={record.status} canEdit={canEdit} />
                </div>
                <DetailRow label="Date" value={formatDateShort(record.date)} />
                <DetailRow label="Business Name" value={record.businessName} />
                {record.contactName && <DetailRow label="Contact" value={record.contactName} />}
                <DetailRow label="Sector" value={record.sector} />
                <DetailRow label="Source" value={record.source} />
                {record.phone && <DetailRow label="Phone" value={record.phone} />}
                {record.email && <DetailRow label="Email" value={record.email} />}
                {record.website && (
                  <div className="px-5 py-3.5 flex items-start justify-between gap-4">
                    <span className="text-xs text-[var(--muted-soft)] font-medium uppercase tracking-wider shrink-0 pt-0.5">Website</span>
                    <div className="text-sm text-right space-y-1">
                      {record.website.split("\n").filter(Boolean).map((url) => (
                        <a
                          key={url}
                          href={url.startsWith("http") ? url : `https://${url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-[var(--brand-dark)] hover:underline break-all"
                        >
                          {url}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                {record.remarks && <DetailRow label="Remarks" value={record.remarks} />}
              </div>
            )}

            {editing && (
              <OutreachForm
                action={updateAction}
                sectors={sectors}
                contactMethods={contactMethods}
                initial={{
                  id: record.id,
                  businessName: record.businessName,
                  contactName: record.contactName ?? "",
                  phone: record.phone,
                  email: record.email,
                  website: record.website ?? "",
                  date: record.date,
                  sector: record.sector,
                  source: record.source,
                  status: record.status,
                  remarks: record.remarks ?? "",
                }}
                submitLabel="Save changes"
              />
            )}
          </div>

          <div className="rounded-2xl border border-border bg-[var(--surface)] p-5">
            <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold mb-4">
              Status History
            </div>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">No status changes yet.</p>
            ) : (
              <ol className="space-y-3">
                {auditLogs.map((log) => {
                  const fromStyle = outreachStatusStyle(log.oldStatus);
                  const toStyle = outreachStatusStyle(log.newStatus);
                  const changer = log.changedById ? creatorMap.get(log.changedById) : null;
                  return (
                    <li key={log.id} className="flex flex-col gap-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <StatusBadge status={log.oldStatus} style={fromStyle} />
                        <span className="text-[var(--muted-soft)] text-[10px]">→</span>
                        <StatusBadge status={log.newStatus} style={toStyle} />
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-[var(--muted-soft)]">
                        <span>{formatDateShort(log.createdAt)}</span>
                        {changer && (
                          <>
                            <span>·</span>
                            <CreatorChip user={changer} prefix="" />
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-5 py-3.5 flex items-start justify-between gap-4">
      <span className="text-xs text-[var(--muted-soft)] font-medium uppercase tracking-wider shrink-0 pt-0.5">{label}</span>
      <span className="text-sm text-right text-[var(--muted)] whitespace-pre-wrap">{value}</span>
    </div>
  );
}

function StatusBadge({
  status,
  style,
}: {
  status: string;
  style: ReturnType<typeof outreachStatusStyle>;
}) {
  return (
    <span
      className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
      style={{ background: style.bg, color: style.fg, border: `1px solid ${style.border}` }}
    >
      {outreachStatusLabel(status)}
    </span>
  );
}
