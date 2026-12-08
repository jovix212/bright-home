"use server";

import { normalizeSchoolLevel } from "@/lib/school-level";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { FEATURES } from "@/config/features";
import { requestDetails, writeAudit } from "@/lib/audit";
import { setFlash } from "@/lib/flash";
import { currentDate } from "@/lib/teacher-calculation";
import { nextStudentCodeNumber, formatStudentCode } from "@/lib/student-code";
import { isCurrentStatus, phoneKey } from "@/lib/student-lifecycle";
import { possibleDuplicates } from "@/lib/registration-server";
import { REGISTRATION, REGISTRATION_START } from "@/lib/lifecycles";
import { parseRegistration, REGISTRATION_MAX_PENDING, REGISTRATION_MAX_PER_IP, REGISTRATION_WINDOW_MS } from "@/lib/registration";

export type RegistrationFormState = { status: "idle" } | { status: "sent" } | { status: "error"; message: string; fieldErrors?: Record<string, string> };

const CLOSED = "Online registration is not open right now. Please contact the centre.";

/**
 * Public: a parent sends their child's details. Nothing is added to the student
 * list here; the row waits for staff to approve or decline it.
 */
export async function submitRegistration(_prev: RegistrationFormState, form: FormData): Promise<RegistrationFormState> {
  if (!FEATURES.students) return { status: "error", message: CLOSED };
  const org = await prisma.orgSettings.findUnique({ where: { id: 1 }, select: { registrationEnabled: true } });
  if (!org?.registrationEnabled) return { status: "error", message: CLOSED };
  // A field people never see; only automated form fillers complete it.
  if (String(form.get("website") ?? "").trim()) return { status: "sent" };
  const parsed = parseRegistration(key => String(form.get(key) ?? ""), Number(currentDate().slice(0, 4)));
  if (!parsed.ok) return { status: "error", message: "Please check the highlighted fields.", fieldErrors: parsed.fieldErrors };
  const d = parsed.data;
  const { ip } = await requestDetails();
  const [recent, waiting, same] = await Promise.all([
    ip ? prisma.registrationRequest.count({ where: { ip, createdAt: { gte: new Date(Date.now() - REGISTRATION_WINDOW_MS) } } }) : 0,
    prisma.registrationRequest.count({ where: { status: "PENDING" } }),
    prisma.registrationRequest.findFirst({ where: { status: "PENDING", phoneKey: d.phoneKey, name: { equals: d.name, mode: "insensitive" } }, select: { id: true } }),
  ]);
  // The same child sent twice (a double tap, or a parent unsure it went through) stays one row.
  if (same) return { status: "sent" };
  if (recent >= REGISTRATION_MAX_PER_IP) return { status: "error", message: "Too many registrations from this device. Please wait an hour, or contact the centre." };
  if (waiting >= REGISTRATION_MAX_PENDING) return { status: "error", message: "We can't take online registrations right now. Please contact the centre." };
  await prisma.registrationRequest.create({ data: { ...d, status: REGISTRATION_START, ip } });
  revalidatePath("/students/registrations");
  return { status: "sent" };
}

/** Approve: claims the PENDING row and creates the student (status New) in one transaction. */
export async function approveRegistration(form: FormData) {
  requireFeature("students");
  const actor = await requirePermission("student.create");
  const id = String(form.get("id") ?? "");
  const request = id ? await prisma.registrationRequest.findUnique({ where: { id } }) : null;
  if (!request) redirect("/students/registrations");
  if (form.get("confirmDifferent") !== "yes" && (await possibleDuplicates(request)).length) {
    await setFlash("This may already be a student. Check the possible matches, then tick “This is a different student” to approve.", "error");
    redirect("/students/registrations");
  }
  const today = currentDate();
  let studentId: string | null = null, taken = false;
  for (let attempt = 0; attempt < 3 && !studentId && !taken; attempt++) {
    try {
      studentId = await prisma.$transaction(async tx => {
        const { count } = await tx.registrationRequest.updateMany({ where: { id, status: { in: [...REGISTRATION.approve.from] } },
          data: { status: REGISTRATION.approve.to, decidedAt: new Date(), decidedById: actor.id, decidedByName: actor.name } });
        if (!count) { taken = true; return null; }
        const student = await tx.student.create({ data: {
          studentCode: formatStudentCode(await nextStudentCodeNumber(tx)), name: request.name, chineseName: request.chineseName,
          birthYear: request.birthYear, dateOfBirth: request.dateOfBirth, gender: request.gender, school: request.school, schoolLevel: normalizeSchoolLevel(request.schoolLevel),
          address: request.address, parentName: request.parentName, parentPhone: request.parentPhone, phoneKey: request.phoneKey, parentEmail: request.parentEmail,
          registeredOn: today, marketingStatus: request.marketingConsent ? "ALLOWED" : "NOT_ALLOWED", status: "NEW", active: isCurrentStatus("NEW"),
          notes: [request.subjects ? `Subjects asked for: ${request.subjects}` : "", request.notes ?? ""].filter(Boolean).join("\n") || null,
          ...(request.secondPhone && phoneKey(request.secondPhone) !== request.phoneKey
            ? { contacts: { create: { phone: request.secondPhone, phoneKey: phoneKey(request.secondPhone), name: request.secondName ?? "", relation: request.secondRelation ?? "" } } } : {}),
        } });
        await tx.registrationRequest.update({ where: { id }, data: { studentId: student.id } });
        await tx.studentStatusEvent.create({ data: { studentId: student.id, fromStatus: null, toStatus: "NEW", effectiveDate: today, reason: "Registered online by the parent", createdById: actor.id, createdByName: actor.name } });
        await writeAudit(tx, { entity: "Student", entityId: student.id, studentId: student.id, action: "CREATE", summary: `Registered ${student.name} (${student.studentCode}) from an online registration`, actor });
        return student.id;
      });
    } catch (error) {
      // Two approvals at once can pick the same next student ID; the transaction rolled back, so try again.
      if ((error as { code?: string }).code !== "P2002" || attempt === 2) { await setFlash("The student could not be created. Reload and try again.", "error"); redirect("/students/registrations"); }
    }
  }
  for (const path of ["/students", "/students/registrations", "/students/to-settle"]) revalidatePath(path);
  if (!studentId) { await setFlash("Someone else has already dealt with this registration.", "info"); redirect("/students/registrations"); }
  await setFlash("Registration approved. Now add the student’s subjects.");
  redirect(FEATURES.tuitionBilling ? `/students/new?studentId=${encodeURIComponent(studentId)}&stage=subjects` : `/students/${encodeURIComponent(studentId)}`);
}

export async function declineRegistration(form: FormData) {
  requireFeature("students");
  const actor = await requirePermission("student.create");
  const id = String(form.get("id") ?? "");
  const reason = String(form.get("reason") ?? "").trim().slice(0, 300) || null;
  const request = id ? await prisma.registrationRequest.findUnique({ where: { id }, select: { name: true } }) : null;
  if (!request) redirect("/students/registrations");
  const moved = await prisma.$transaction(async tx => {
    const { count } = await tx.registrationRequest.updateMany({ where: { id, status: { in: [...REGISTRATION.decline.from] } },
      data: { status: REGISTRATION.decline.to, decidedAt: new Date(), decidedById: actor.id, decidedByName: actor.name, declineReason: reason } });
    if (count) await writeAudit(tx, { entity: "Registration", entityId: id, action: "DECLINE", summary: `Declined the online registration for ${request.name}`, reason, actor });
    return count > 0;
  });
  await setFlash(moved ? "Registration declined" : "Someone else has already dealt with this registration.", "info");
  for (const path of ["/students", "/students/registrations", "/students/to-settle"]) revalidatePath(path);
  redirect("/students/registrations");
}
