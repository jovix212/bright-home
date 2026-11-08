import "dotenv/config";
import crypto from "node:crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { FEATURES } from "../src/config/features";

const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL! }),
});

import { DEFAULT_PERMISSIONS } from "../src/lib/permission-registry";

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

// `feature` ties a permission to its pick-and-plug module (src/config/features.ts);
// permissions without one are Foundation and always seed.


async function main() {
  // Org settings (singleton)
  await prisma.orgSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });

  // Default owner account — override via OWNER_EMAIL / OWNER_PASSWORD env vars
  const ownerEmail = process.env.OWNER_EMAIL ?? "admin@test.com";
  const ownerPassword = process.env.OWNER_PASSWORD ?? "admin123";
  const existing = await prisma.user.findUnique({ where: { email: ownerEmail } });
  if (!existing) {
    await prisma.user.create({
      data: {
        email: ownerEmail,
        password: hashPassword(ownerPassword),
        name: process.env.OWNER_NAME ?? "Account Owner",
        role: "OWNER",
      },
    });
    console.log(`Created owner: ${ownerEmail}`);
  }

  // Permissions
  //
  // `feature` is registry metadata for the pick-and-plug filter above, not a
  // Permission column — spreading the whole object into `create` makes Prisma
  // reject the call, so the columns are listed explicitly.
  for (const perm of DEFAULT_PERMISSIONS) {
    const row = {
      key: perm.key,
      label: perm.label,
      description: perm.description,
      category: perm.category,
      sortOrder: perm.sortOrder,
      adminOnly: "adminOnly" in perm ? Boolean(perm.adminOnly) : false,
    };
    await prisma.permission.upsert({
      where: { key: row.key },
      update: {
        label: row.label,
        description: row.description,
        category: row.category,
        sortOrder: row.sortOrder,
        adminOnly: row.adminOnly,
      },
      create: row,
    });
  }

  // Drop permissions that no longer exist in the registry, so a build that
  // switched a module off doesn't leave orphan checkboxes on the admin screen.
  const known = DEFAULT_PERMISSIONS.map((p) => p.key);
  const removed = await prisma.permission.deleteMany({ where: { key: { notIn: known } } });
  if (removed.count) console.log(`Removed ${removed.count} stale permissions`);
  console.log(`Seeded ${DEFAULT_PERMISSIONS.length} permissions`);

  // Line item presets (invoicing module only)
  const presetCount = FEATURES.invoicing ? await prisma.lineItemPreset.count() : -1;
  if (presetCount === 0) {
    await prisma.lineItemPreset.createMany({
      data: [
        { description: "Daycare Fee",     defaultPrice: 650, priceLabel: "RM 650",      sortOrder: 1 },
        { description: "Material Fee",    defaultPrice: 54,  priceLabel: "RM 650/12",   sortOrder: 2 },
        { description: "Registration Fee", defaultPrice: 50,  priceLabel: "RM 50",      sortOrder: 3 },
        { description: "Deposit",          defaultPrice: 650, priceLabel: "RM 650",     sortOrder: 4 },
        { description: "Tuition Fee",      defaultPrice: 700, priceLabel: "RM 700",     sortOrder: 5 },
      ],
    });
    console.log("Seeded 5 line item presets");
  }

  // Expense categories (expenses module only)
  const catCount = FEATURES.expenses ? await prisma.expenseCategory.count() : -1;
  if (catCount === 0) {
    await prisma.expenseCategory.createMany({
      data: [
        { name: "Utilities",       sortOrder: 1 },
        { name: "Supplies",        sortOrder: 2 },
        { name: "Premises",        sortOrder: 3 },
        { name: "Staff Costs",     sortOrder: 4 },
        { name: "Food & Catering", sortOrder: 5 },
        { name: "Maintenance",     sortOrder: 6 },
        { name: "Transport",       sortOrder: 7 },
        { name: "Miscellaneous",   sortOrder: 8 },
      ],
    });
    console.log("Seeded 8 expense categories");
  }

  // Outreach option lists (outreach module only)
  const sectorCount = FEATURES.outreach ? await prisma.outreachSector.count() : -1;
  if (sectorCount === 0) {
    await prisma.outreachSector.createMany({
      data: [
        { name: "Childcare & Education", sortOrder: 1 },
        { name: "Professional Services", sortOrder: 2 },
        { name: "Retail & E-commerce", sortOrder: 3 },
        { name: "Food & Beverage", sortOrder: 4 },
        { name: "Health & Wellness", sortOrder: 5 },
      ],
    });
    console.log("Seeded 5 outreach sectors");
  }

  const methodCount = FEATURES.outreach ? await prisma.outreachContactMethod.count() : -1;
  if (methodCount === 0) {
    await prisma.outreachContactMethod.createMany({
      data: [
        { name: "WhatsApp", sortOrder: 1 },
        { name: "Email", sortOrder: 2 },
        { name: "Instagram", sortOrder: 3 },
        { name: "Facebook", sortOrder: 4 },
        { name: "Referral", sortOrder: 5 },
        { name: "Website", sortOrder: 6 },
      ],
    });
    console.log("Seeded 6 outreach contact methods");
  }

  // Sample students (students module only).
  //
  // Fiction only. This seed runs on demo instances shown to prospects, so no
  // real family names and no dialable numbers — 011-1100 xxxx is inside the
  // unallocated block reserved for drama/examples.
  const studentCount = FEATURES.students ? await prisma.student.count() : -1;
  // A go-live database (docs/migration) starts with no students: SEED_SAMPLE_STUDENTS=0 skips these.
  if (studentCount === 0 && process.env.SEED_SAMPLE_STUDENTS !== "0") {
    await prisma.student.createMany({
      data: [
        { name: "Amir Danial",   parentName: "Mr. Rahman", parentPhone: "011-1100 0001" },
        { name: "Chloe Wong",    parentName: "Mrs. Wong",  parentPhone: "011-1100 0002" },
        { name: "Sofia Iskandar", parentName: "Mr. Iskandar", parentPhone: "011-1100 0003" },
        { name: "Ravi Kumar",    parentName: "Mrs. Kumar", parentPhone: "011-1100 0004" },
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
