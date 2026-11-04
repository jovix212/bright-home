"use server";

import crypto from "node:crypto";
import * as XLSX from "xlsx";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { currentDate } from "@/lib/teacher-calculation";
import { validateImport, type ImportRow } from "@/lib/student-import";
import { findDuplicateStudents, isCurrentStatus, nextStudentCode } from "@/lib/student-lifecycle";

export type ImportPreview = {
  status: "idle" | "error" | "preview" | "done";
  message?: string;
  fingerprint?: string;
  rows?: (Pick<ImportRow, "line" | "name" | "birthYear" | "schoolLevel" | "parentName" | "parentPhone" | "status" | "errors" | "warnings"> & { duplicate?: string })[];
  counts?: { ready: number; duplicates: number; errors: number };
  imported?: number;
};

async function readRows(form: FormData) {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) throw new Error("Choose the filled-in Excel template.");
  if (file.size > 2.5 * 1024 * 1024) throw new Error("The file is larger than 2.5 MB. Split it into smaller files.");
  const buffer = Buffer.from(await file.arrayBuffer());
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const sheet = wb.Sheets["Students"] ?? wb.Sheets[wb.SheetNames[0]];
  const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: true });
  const result = validateImport(records, Number(currentDate().slice(0, 4)));
  if (result.missingColumns.length) throw new Error(`Missing columns: ${result.missingColumns.join(", ")}. Use the latest template.`);
  if (!result.rows.length) throw new Error("No student rows found.");
  const fingerprint = crypto.createHash("sha256").update(buffer).digest("hex");
  const existing = await prisma.student.findMany({ where: { OR: [{ phoneKey: { in: [...new Set(result.rows.map(r => r.phoneKey))] } }, { name: { in: result.rows.map(r => r.name), mode: "insensitive" } }] }, select: { id: true, name: true, chineseName: true, birthYear: true, phoneKey: true, studentCode: true } });
  const rows = result.rows.map(r => {
    const match = findDuplicateStudents(r, existing).find(m => m.strength === "strong");
    return { ...r, duplicate: match ? `${match.name}${existing.find(e => e.id === match.id)?.studentCode ? ` (${existing.find(e => e.id === match.id)!.studentCode})` : ""}` : undefined };
  });
  return { rows, fingerprint };
}

export async function previewStudentImport(_prev: ImportPreview, form: FormData): Promise<ImportPreview> {
  await requirePermission("student.import");
  try {
    const { rows, fingerprint } = await readRows(form);
    const counts = { ready: rows.filter(r => !r.errors.length && !r.duplicate).length, duplicates: rows.filter(r => !r.errors.length && r.duplicate).length, errors: rows.filter(r => r.errors.length).length };
    return { status: "preview", fingerprint, counts, rows: rows.map(({ line, name, birthYear, schoolLevel, parentName, parentPhone, status, errors, warnings, duplicate }) => ({ line, name, birthYear, schoolLevel, parentName, parentPhone, status, errors, warnings, duplicate })) };
  } catch (e) { return { status: "error", message: e instanceof Error ? e.message : "The file could not be read." }; }
}

/** Imports only rows that passed validation and are not likely duplicates. Re-validates the same file. */
export async function commitStudentImport(_prev: ImportPreview, form: FormData): Promise<ImportPreview> {
  const actor = await requirePermission("student.import");
  try {
    const { rows, fingerprint } = await readRows(form);
    if (fingerprint !== form.get("fingerprint")) return { status: "error", message: "The file changed since the preview. Preview it again before importing." };
    const ready = rows.filter(r => !r.errors.length && !r.duplicate);
    if (!ready.length) return { status: "error", message: "No rows are ready to import." };
    const today = currentDate();
    const imported = await prisma.$transaction(async tx => {
      await tx.$executeRaw`LOCK TABLE "Student" IN SHARE ROW EXCLUSIVE MODE`;
      const codes = await tx.student.findMany({ where: { studentCode: { startsWith: "S" } }, select: { studentCode: true }, orderBy: { studentCode: "desc" }, take: 50 });
      let code = nextStudentCode(codes.map(c => c.studentCode));
      for (const r of ready) {
        const student = await tx.student.create({ data: {
          studentCode: code, name: r.name, chineseName: r.chineseName, birthYear: r.birthYear, dateOfBirth: r.dateOfBirth, gender: r.gender, school: r.school,
          schoolLevel: r.schoolLevel, address: r.address, parentName: r.parentName, parentPhone: r.parentPhone, phoneKey: r.phoneKey, parentEmail: r.parentEmail,
          parentTelegram: r.parentTelegram, registeredOn: r.registeredOn ?? today, status: r.status, marketingStatus: r.marketingStatus, notes: r.notes, active: isCurrentStatus(r.status),
        } });
        await tx.studentStatusEvent.create({ data: { studentId: student.id, toStatus: r.status, effectiveDate: r.registeredOn ?? today, reason: "Imported from Excel", createdById: actor.id, createdByName: actor.name } });
        code = nextStudentCode([code]);
      }
      await writeAudit(tx, { entity: "StudentImport", entityId: fingerprint.slice(0, 16), action: "IMPORT", summary: `Imported ${ready.length} students from Excel (${rows.length - ready.length} rows skipped)`, actor });
      return ready.length;
    }, { timeout: 120000, maxWait: 15000 });
    revalidatePath("/students");
    return { status: "done", imported, message: `${imported} students imported. ${rows.length - imported} rows were skipped.` };
  } catch (e) { return { status: "error", message: e instanceof Error ? e.message : "Import failed. Nothing was saved." }; }
}
