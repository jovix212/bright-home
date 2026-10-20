import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { saveTeacherIdentity, saveTeacherSignIn } from "../src/lib/teacher-identity";
import { randomUUID } from "node:crypto";
async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  if (process.env.BRIGHT_HOME_QA !== "1" || process.env.NEON_LOCAL !== "1" || !["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/bright_home_qa_20261015") throw new Error("Separate local QA database only.");
  const actor = await prisma.user.findUniqueOrThrow({ where: { email: "owner@qa.test" } });
  const prefix = `identity-${randomUUID()}`, rollback = new Error("Rollback QA identities");
  let checks = 0;
  try { await prisma.$transaction(async tx => {
    const input = { id: "", name: "QA Identity Teacher", startMonth: "2026-10", endMonth: "", notes: "", mode: "COMMISSION" as const };
    const id = await saveTeacherIdentity(tx, actor.id, { ...input, login: { email: `${prefix}@qa.test`, password: "test-hash" } });
    const teacher = await tx.teacher.findUniqueOrThrow({ where: { id }, include: { user: true, payArrangements: true } });
    assert.equal(teacher.user?.role, "TEACHER"); assert.equal(teacher.name, teacher.user?.name); assert.equal(teacher.payArrangements.length, 1); checks++;
    await saveTeacherIdentity(tx, actor.id, { ...input, id, name: "Updated teacher" });
    assert.equal((await tx.user.findUniqueOrThrow({ where: { id: teacher.userId! } })).name, "Updated teacher"); checks++;
    await saveTeacherSignIn(tx, actor.id, { teacherId: id, email: `${prefix}@qa.test`, active: false });
    await saveTeacherIdentity(tx, actor.id, { ...input, id, name: "Edit with sign-in blocked" });
    assert.equal((await tx.user.findUniqueOrThrow({ where: { id: teacher.userId! } })).active, false); checks++;
    await saveTeacherSignIn(tx, actor.id, { teacherId: id, email: `${prefix}@qa.test`, active: true });
    assert.equal((await tx.teacher.findUniqueOrThrow({ where: { id } })).userId, teacher.userId); checks++;
    await assert.rejects(saveTeacherSignIn(tx, teacher.userId!, { teacherId: id, email: `${prefix}@qa.test`, active: true }), /finance staff/); checks++;
    const offlineId = await saveTeacherIdentity(tx, actor.id, { ...input, name: "Offline teacher" });
    assert.equal((await tx.teacher.findUniqueOrThrow({ where: { id: offlineId } })).userId, null); checks++;
    await saveTeacherSignIn(tx, actor.id, { teacherId: offlineId, email: `${prefix}-offline@qa.test`, active: true, password: "test-hash" });
    assert.ok((await tx.teacher.findUniqueOrThrow({ where: { id: offlineId } })).userId); checks++;
    const count = await tx.teacher.count();
    await assert.rejects(saveTeacherIdentity(tx, actor.id, { ...input, login: { email: `${prefix}@qa.test`, password: "test-hash" } }), /already has an account/);
    assert.equal(await tx.teacher.count(), count); checks++;
    const legacy = await tx.user.create({ data: { name: "Existing teacher", email: `${prefix}-legacy@qa.test`, password: "test-hash", role: "TEACHER", active: false } });
    const legacyId = await saveTeacherIdentity(tx, actor.id, { ...input, existingAccountId: legacy.id });
    assert.equal((await tx.teacher.findUniqueOrThrow({ where: { id: legacyId } })).name, legacy.name);
    await assert.rejects(saveTeacherIdentity(tx, actor.id, { ...input, existingAccountId: legacy.id }), /already set up/); checks++;
    await assert.rejects(saveTeacherIdentity(tx, actor.id, { ...input, id, existingAccountId: legacy.id }), /Sign-in & billing/); checks++;
    const approved = await tx.teacherStatement.findFirst({ select: { teacherId: true } });
    if (approved) {
      const old = await tx.teacher.findUniqueOrThrow({ where: { id: approved.teacherId } });
      await assert.rejects(saveTeacherIdentity(tx, actor.id, { ...input, id: old.id, name: old.name, startMonth: "2026-01" }), /approved statement/); checks++;
    }
    throw rollback;
  }, { isolationLevel: "Serializable", timeout: 30000 }); } catch(error) { if (error !== rollback) throw error; }
  console.log(`${checks} real-database teacher identity checks passed; QA changes rolled back.`);
}
main().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
