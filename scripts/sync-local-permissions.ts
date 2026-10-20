import { prisma } from "../src/lib/db";
import { DEFAULT_PERMISSIONS } from "../src/lib/permission-registry";
async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  if (process.env.NEON_LOCAL !== "1" || !["localhost", "127.0.0.1"].includes(url.hostname)) throw Error("Local Docker database only.");
  for (const p of DEFAULT_PERMISSIONS) {
    const data = { key: p.key, label: p.label, description: p.description, category: p.category, sortOrder: p.sortOrder, adminOnly: "adminOnly" in p && Boolean(p.adminOnly) };
    await prisma.permission.upsert({ where: { key: p.key }, create: data, update: data });
  }
  console.log(`Synced ${DEFAULT_PERMISSIONS.length} permission definitions in ${url.pathname}; existing grants and business records retained.`);
}
main().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
