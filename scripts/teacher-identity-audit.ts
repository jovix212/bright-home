import { prisma } from "../src/lib/db";

async function main() {
  const target = new URL(process.env.DATABASE_URL ?? "");
  if (process.env.NEON_LOCAL !== "1" || !["localhost", "127.0.0.1"].includes(target.hostname)) throw new Error("Local inspection only.");
  const [users, teachers] = await Promise.all([
    prisma.user.findMany({ where: { role: "TEACHER" }, select: { id: true, name: true, active: true, teacherProfile: { select: { id: true } } } }),
    prisma.teacher.findMany({ select: { id: true, name: true, userId: true, user: { select: { name: true, role: true } } } }),
  ]);
  console.log(JSON.stringify({ database: target.pathname, teacherAccounts: users.length, teacherProfiles: teachers.length,
    accountsNeedingSetup: users.filter(u => !u.teacherProfile),
    profilesWithoutSignIn: teachers.filter(t => !t.userId).map(t => ({ id: t.id, name: t.name })),
    inconsistentIdentities: teachers.filter(t => t.user && (t.user.role !== "TEACHER" || t.user.name !== t.name)),
  }, null, 2));
}
main().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
