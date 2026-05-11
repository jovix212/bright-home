import path from "node:path";
import crypto from "node:crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const rawUrl = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
const resolvedUrl = rawUrl.startsWith("file:")
  ? `file:${path.resolve(process.cwd(), rawUrl.slice(5))}`
  : rawUrl;

const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: resolvedUrl }),
});

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

async function main() {
  // Org settings (singleton)
  await prisma.orgSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });

  // Default owner account
  const ownerEmail = "owner@brighthome.local";
  const existing = await prisma.user.findUnique({ where: { email: ownerEmail } });
  if (!existing) {
    await prisma.user.create({
      data: {
        email: ownerEmail,
        password: hashPassword("brighthome"),
        name: "Bright Home Owner",
        role: "OWNER",
      },
    });
    console.log(`Created owner: ${ownerEmail} / brighthome`);
  }

  // Line item presets — match Bright Home's current invoice
  const presetCount = await prisma.lineItemPreset.count();
  if (presetCount === 0) {
    await prisma.lineItemPreset.createMany({
      data: [
        { description: "Daycare Fee", defaultPrice: 650, priceLabel: "RM650", sortOrder: 1 },
        { description: "Material Fee", defaultPrice: 54, priceLabel: "RM650/12", sortOrder: 2 },
        { description: "Registration Fee", defaultPrice: 50, priceLabel: "RM50", sortOrder: 3 },
        { description: "Deposit", defaultPrice: 650, priceLabel: "RM650", sortOrder: 4 },
        { description: "Tuition Fee", defaultPrice: 700, priceLabel: "RM700", sortOrder: 5 },
      ],
    });
    console.log("Seeded 5 line item presets");
  }

  // Sample students
  const studentCount = await prisma.student.count();
  if (studentCount === 0) {
    await prisma.student.createMany({
      data: [
        { name: "Leon Tay Yu Teng", parentName: "Mr. Tay", parentPhone: "0123717808" },
        { name: "Aaron Lim", parentName: "Mrs. Lim", parentPhone: "0129991111" },
        { name: "Sophia Chen", parentName: "Mr. Chen", parentPhone: "0188882222" },
        { name: "Aini Hamzah", parentName: "Mrs. Hamzah", parentPhone: "0177773333" },
      ],
    });
    console.log("Seeded 4 sample students");
  }

  console.log("Seed complete.");
}

main()
  .then(() => prisma.$disconnect())
  .catch((err) => {
    console.error(err);
    return prisma.$disconnect().then(() => process.exit(1));
  });
