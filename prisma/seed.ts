import "dotenv/config";
import crypto from "node:crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { FEATURES, type ModuleKey } from "../src/config/features";

const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL! }),
});

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

// `feature` ties a permission to its pick-and-plug module (src/config/features.ts);
// permissions without one are Foundation and always seed.
const ALL_PERMISSIONS = [
  // Expenses
  { key: "expense.create", label: "Record Expenses",       description: "Create new expense entries",        category: "expenses", sortOrder: 1, feature: "expenses" },
  { key: "expense.edit",   label: "Edit Expenses",         description: "Edit existing expense entries",     category: "expenses", sortOrder: 2, feature: "expenses" },
  { key: "expense.delete", label: "Delete Expenses",       description: "Delete expense entries",            category: "expenses", sortOrder: 3, feature: "expenses" },
  // Settings
  { key: "preset.manage",  label: "Manage Presets & Categories", description: "Add/edit/delete line item presets and expense categories", category: "settings", sortOrder: 1, feature: "invoicing" },
  // Users — admin only (not editable for STAFF)
  { key: "user.manage",    label: "Manage Users",          description: "Create and manage user accounts",   category: "admin",    sortOrder: 1, adminOnly: true },
];

const DEFAULT_PERMISSIONS = ALL_PERMISSIONS.filter(
  (p) => !("feature" in p) || FEATURES[p.feature as ModuleKey],
);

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
        name: "Bright Home Owner",
        role: "OWNER",
      },
    });
    console.log(`Created owner: ${ownerEmail}`);
  }

  // Permissions
  for (const perm of DEFAULT_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: perm.key },
      update: { label: perm.label, description: perm.description, category: perm.category, sortOrder: perm.sortOrder },
      create: perm,
    });
  }
  console.log(`Seeded ${DEFAULT_PERMISSIONS.length} permissions`);

  // Line item presets (invoicing module only)
  const presetCount = FEATURES.invoicing ? await prisma.lineItemPreset.count() : -1;
  if (presetCount === 0) {
    await prisma.lineItemPreset.createMany({
      data: [
        { description: "Daycare Fee",     defaultPrice: 650, priceLabel: "RM650",      sortOrder: 1 },
        { description: "Material Fee",    defaultPrice: 54,  priceLabel: "RM650/12",   sortOrder: 2 },
        { description: "Registration Fee", defaultPrice: 50,  priceLabel: "RM50",      sortOrder: 3 },
        { description: "Deposit",          defaultPrice: 650, priceLabel: "RM650",     sortOrder: 4 },
        { description: "Tuition Fee",      defaultPrice: 700, priceLabel: "RM700",     sortOrder: 5 },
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
        { name: "Rent",            sortOrder: 3 },
        { name: "Salaries",        sortOrder: 4 },
        { name: "Food & Catering", sortOrder: 5 },
        { name: "Maintenance",     sortOrder: 6 },
        { name: "Transport",       sortOrder: 7 },
        { name: "Miscellaneous",   sortOrder: 8 },
      ],
    });
    console.log("Seeded 8 expense categories");
  }

  // Sample students (students module only)
  const studentCount = FEATURES.students ? await prisma.student.count() : -1;
  if (studentCount === 0) {
    await prisma.student.createMany({
      data: [
        { name: "Leon Tay Yu Teng", parentName: "Mr. Tay",    parentPhone: "0123717808" },
        { name: "Aaron Lim",        parentName: "Mrs. Lim",   parentPhone: "0129991111" },
        { name: "Sophia Chen",      parentName: "Mr. Chen",   parentPhone: "0188882222" },
        { name: "Aini Hamzah",      parentName: "Mrs. Hamzah", parentPhone: "0177773333" },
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
