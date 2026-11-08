// ── Demo reset ───────────────────────────────────────────────────────────────
//
// Restores a demo instance to a known, presentable state: fictional centre,
// twelve students, six months of billing history with a believable revenue
// curve, live "needs attention" rows, expenses, and an outreach pipeline.
//
//   npm run db:demo-reset
//
// DESTRUCTIVE: wipes every invoice, student, expense and outreach record in the
// target database. Users, permissions, presets and option lists are preserved.
//
// SAFETY: refuses to run unless the target already looks like a demo instance
// (see assertSafeTarget). Point it at a real client's database and it aborts
// instead of deleting their billing history. `DEMO_RESET_FORCE=1` overrides —
// only ever use that on a database you are certain is disposable.
//
// All data is fiction. Phone numbers use the unallocated 011-1100 xxxx block so
// nothing here can dial a real person, and the email sits on the RFC 2606
// .example TLD so it can never reach a real inbox.

import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { FEATURES } from "../src/config/features";
import { formatRM } from "../src/lib/format";

const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL! }),
});

// Names any previous demo reset may have left behind. A database carrying one
// of these (or no org name at all) is considered disposable.
const KNOWN_DEMO_NAMES = ["", "Sunrise Daycare", "Little Explorers", "Your Business"];

const ORG = {
  name: "Sunrise Daycare",
  tagline: "Childcare & Early Learning",
  phone: "011-1100 0000",
  email: "hello@sunrisedaycare.example",
  address: "12 Jalan Contoh, Taman Demo, 47100 Puchong, Selangor",
  bankName: "MAYBANK",
  bankAccountName: "SUNRISE DAYCARE SDN BHD",
  bankAccountNumber: "1234 5678 9012",
  // Left blank on purpose: the sidebar falls back to `name`, so renaming the
  // business in Settings rebrands the whole app in one field.
  appName: "",
  appInitials: "",
  attentionDays: 7,
};

// `joinedMonthsAgo` drives the growth curve on the dashboard sparkline —
// earlier joiners bill for more months, so revenue climbs month over month.
const STUDENTS = [
  { name: "Amir Danial",      parent: "Pn. Salmah",   fee: 650, plan: "Daycare Fee",  joinedMonthsAgo: 5 },
  { name: "Chloe Wong",       parent: "Mrs. Wong",    fee: 650, plan: "Daycare Fee",  joinedMonthsAgo: 5 },
  { name: "Sofia Iskandar",   parent: "En. Iskandar", fee: 450, plan: "Daycare Fee",  joinedMonthsAgo: 5 },
  { name: "Ravi Kumar",       parent: "Mrs. Kumar",   fee: 650, plan: "Daycare Fee",  joinedMonthsAgo: 5 },
  { name: "Nur Aleeya",       parent: "Pn. Hasnah",   fee: 650, plan: "Daycare Fee",  joinedMonthsAgo: 4 },
  { name: "Ethan Tan",        parent: "Mr. Tan",      fee: 450, plan: "Daycare Fee",  joinedMonthsAgo: 4 },
  { name: "Priya Devi",       parent: "Mrs. Devi",    fee: 700, plan: "Tuition Fee",  joinedMonthsAgo: 3 },
  { name: "Muhammad Haziq",   parent: "En. Zulkifli", fee: 650, plan: "Daycare Fee",  joinedMonthsAgo: 3 },
  { name: "Olivia Lim",       parent: "Mrs. Lim",     fee: 650, plan: "Daycare Fee",  joinedMonthsAgo: 2 },
  { name: "Arjun Selvam",     parent: "Mr. Selvam",   fee: 700, plan: "Tuition Fee",  joinedMonthsAgo: 2 },
  { name: "Nurul Izzah",      parent: "Pn. Rohani",   fee: 450, plan: "Daycare Fee",  joinedMonthsAgo: 1 },
  { name: "Daniel Chong",     parent: "Mr. Chong",    fee: 650, plan: "Daycare Fee",  joinedMonthsAgo: 0 },
];

// Sized against the revenue this seed generates: 12 students at RM450-700 bill
// roughly RM8,200 a month, so a full month of costs lands near RM6,300 and the
// centre runs a modest profit. A demo dashboard reporting a loss invites the
// wrong question from a prospect.
//
// `variable` costs scale with how many students were enrolled that month —
// fewer children means fewer staff hours, less food, a shorter van route. Fixed
// costs (rent, utilities, maintenance) do not move, which is why the earliest
// months are lean rather than loss-making.
const EXPENSE_TEMPLATES = [
  { category: "Premises",        vendor: "Puchong Property Mgmt", amount: 1800, description: "Monthly centre rental",         variable: false },
  { category: "Staff Costs",     vendor: "Payroll",               amount: 2800, description: "Teaching staff payroll",        variable: true  },
  { category: "Utilities",       vendor: "Tenaga Nasional",       amount: 320,  description: "Electricity",                   variable: false },
  { category: "Utilities",       vendor: "Air Selangor",          amount: 85,   description: "Water",                         variable: false },
  { category: "Food & Catering", vendor: "Segar Fresh Mart",      amount: 780,  description: "Meals and snacks",              variable: true  },
  { category: "Supplies",        vendor: "Popular Bookstore",     amount: 190,  description: "Craft and learning materials",  variable: true  },
  { category: "Transport",       vendor: "Van Service",           amount: 350,  description: "Daily pickup route",            variable: true  },
  { category: "Maintenance",     vendor: "CoolAir Servicing",     amount: 145,  description: "Aircond servicing",             variable: false },
  { category: "Miscellaneous",   vendor: "Assorted",              amount: 95,   description: "Sundry expenses",               variable: false },
];

const OUTREACH_SECTORS = [
  "Childcare & Education",
  "Professional Services",
  "Retail & E-commerce",
  "Food & Beverage",
  "Health & Wellness",
];

const OUTREACH_METHODS = ["WhatsApp", "Email", "Instagram", "Facebook", "Referral", "Website"];

const OUTREACH_PROSPECTS = [
  { business: "Maple Kids Academy", contact: "Aina", sector: "Childcare & Education", source: "Referral", status: "CONVERTED", daysAgo: 92, remarks: "Started with invoice and student-record modules." },
  { business: "Northstar Tuition", contact: "Mr. Lee", sector: "Childcare & Education", source: "Email", status: "CONVERTED", daysAgo: 78, remarks: "Requested a phased rollout proposal." },
  { business: "Fabrikam Wellness", contact: "Nadia", sector: "Health & Wellness", source: "Instagram", status: "APPOINTMENT_DONE", daysAgo: 48, remarks: "Demo completed; follow up on reporting needs." },
  { business: "Contoso Creative", contact: "Hariz", sector: "Professional Services", source: "WhatsApp", status: "APPOINTMENT_DONE", daysAgo: 36, remarks: "Interested in CRM and quotation workflow." },
  { business: "Northwind Pantry", contact: "Mei Lin", sector: "Food & Beverage", source: "Facebook", status: "APPOINTMENT_DONE", daysAgo: 29, remarks: "Needs expense tracking for two outlets." },
  { business: "Adventure Works Studio", contact: "Sarah", sector: "Professional Services", source: "Website", status: "APPOINTMENT_MADE", daysAgo: 18, remarks: "Online demo booked for next week." },
  { business: "Blue Yonder Learning", contact: "Faiz", sector: "Childcare & Education", source: "Referral", status: "APPOINTMENT_MADE", daysAgo: 14, remarks: "Asked to include staff permissions in the demo." },
  { business: "Tailspin Boutique", contact: "Amira", sector: "Retail & E-commerce", source: "Instagram", status: "TEXTED", daysAgo: 10, remarks: "Shared the technical demo portal link." },
  { business: "Woodgrove Cafe", contact: "Daniel", sector: "Food & Beverage", source: "WhatsApp", status: "TEXTED", daysAgo: 8, remarks: "Follow up after the weekend." },
  { business: "Wide World Imports", contact: "Kumar", sector: "Retail & E-commerce", source: "Email", status: "TEXTED", daysAgo: 5, remarks: "Sent feature catalogue and pricing." },
  { business: "City Power Fitness", contact: "Izzah", sector: "Health & Wellness", source: "Facebook", status: "NEW", daysAgo: 3, remarks: "Inbound enquiry about member billing." },
  { business: "Proseware Advisory", contact: "Jason", sector: "Professional Services", source: "Website", status: "NEW", daysAgo: 1, remarks: "New assessment-form submission." },
  { business: "Lucerne Grocer", contact: "Shalini", sector: "Retail & E-commerce", source: "WhatsApp", status: "CALLED_NOT_INTERESTED", daysAgo: 22, remarks: "Using an existing POS contract until year-end." },
  { business: "Alpine Early Years", contact: "Mariam", sector: "Childcare & Education", source: "Email", status: "REJECTED", daysAgo: 41, remarks: "Project timing does not fit the current intake." },
] as const;

// Deterministic PRNG — the same demo data every run, so a rehearsed walkthrough
// still matches what is on screen on the day.
function makeRng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
}
const rnd = makeRng(20260803);

function monthStart(base: Date, monthsAgo: number) {
  return new Date(base.getFullYear(), base.getMonth() - monthsAgo, 1);
}

async function assertSafeTarget() {
  if (process.env.DEMO_RESET_FORCE === "1") {
    console.log("⚠  DEMO_RESET_FORCE=1 — skipping the safety check.");
    return;
  }
  const org = await prisma.orgSettings.findUnique({ where: { id: 1 } });
  const name = (org?.name ?? "").trim();
  if (!KNOWN_DEMO_NAMES.includes(name)) {
    const counts = {
      invoices: await prisma.invoice.count(),
      students: await prisma.student.count(),
      outreach: FEATURES.outreach ? await prisma.outreach.count() : 0,
    };
    console.error(
      `\n✕ Refusing to run.\n\n` +
        `  This database belongs to "${name}" and holds ${counts.invoices} invoice(s) ` +
        `and ${counts.students} student(s).\n` +
        `  db:demo-reset deletes all of that.\n\n` +
        `  If this really is a disposable demo database, re-run with:\n` +
        `      DEMO_RESET_FORCE=1 npm run db:demo-reset\n`,
    );
    process.exit(1);
  }
}

async function main() {
  if (!FEATURES.invoicing || !FEATURES.students) {
    console.error("✕ demo-reset needs the invoicing and students modules enabled.");
    process.exit(1);
  }

  await assertSafeTarget();

  const now = new Date();

  // ── Wipe transactional data (items cascade from invoices) ──
  if (FEATURES.accounting) await prisma.journalEntry.deleteMany();
  await prisma.invoice.deleteMany();
  if (FEATURES.tuitionBilling) {
    await prisma.studentEnrollment.deleteMany();
    await prisma.studentBillingAccess.deleteMany();
    await prisma.feePlanRate.deleteMany();
    await prisma.feePlan.deleteMany();
    await prisma.subject.deleteMany();
  }
  await prisma.student.deleteMany();
  await prisma.expense.deleteMany();
  if (FEATURES.outreach) await prisma.outreach.deleteMany();
  console.log("Cleared invoices, students, expenses and outreach records.");

  // ── Org identity ──
  await prisma.orgSettings.update({ where: { id: 1 }, data: ORG });
  console.log(`Org set to "${ORG.name}".`);

  // ── Students ──
  const created = [];
  for (let i = 0; i < STUDENTS.length; i++) {
    const s = STUDENTS[i];
    created.push({
      row: await prisma.student.create({
        data: {
          name: s.name,
          parentName: s.parent,
          parentPhone: `011-1100 ${String(i + 1).padStart(4, "0")}`,
          active: true,
        },
      }),
      spec: s,
    });
  }
  console.log(`Seeded ${created.length} students.`);

  // ── Six months of billing ──
  // Older months are fully settled; the last two carry the live states that
  // make the dashboard interesting (overdue, due-soon, and an unsent draft).
  let number = 1000;
  let invoiceCount = 0;
  const statusTally: Record<string, number> = { DRAFT: 0, SENT: 0, PAID: 0 };

  for (let monthsAgo = 5; monthsAgo >= 0; monthsAgo--) {
    const issue = monthStart(now, monthsAgo);
    issue.setDate(2);
    const due = new Date(issue);
    due.setDate(issue.getDate() + 14);

    for (const { row, spec } of created) {
      if (spec.joinedMonthsAgo < monthsAgo) continue; // not enrolled yet

      let status: "DRAFT" | "SENT" | "PAID" = "PAID";
      let paidAt: Date | null = new Date(issue.getTime() + 5 * 86400000);
      let dueDate: Date | null = due;

      if (monthsAgo === 1) {
        // Last month: two families still haven't paid -> shows as overdue.
        if (statusTally.SENT < 2 && rnd() < 0.35) {
          status = "SENT";
          paidAt = null;
        }
      } else if (monthsAgo === 0) {
        // Current month: a spread of states.
        const r = rnd();
        if (r < 0.25) {
          status = "DRAFT";
          paidAt = null;
          dueDate = null;
        } else if (r < 0.7) {
          status = "SENT";
          paidAt = null;
          // Due inside the 7-day attention window so the dashboard lights up.
          dueDate = new Date(now.getTime() + Math.floor(rnd() * 6 + 1) * 86400000);
        }
      }

      const items: {
        description: string;
        unitPriceLabel: string | null;
        unitPrice: number;
        quantity: number;
        amount: number;
        sortOrder: number;
      }[] = [
        {
          description: spec.plan,
          unitPriceLabel: formatRM(spec.fee),
          unitPrice: spec.fee,
          quantity: 1,
          amount: spec.fee,
          sortOrder: 1,
        },
      ];

      // First invoice for a family carries registration + deposit.
      if (spec.joinedMonthsAgo === monthsAgo) {
        items.push({ description: "Registration Fee", unitPriceLabel: formatRM(50), unitPrice: 50, quantity: 1, amount: 50, sortOrder: 2 });
        items.push({ description: "Deposit", unitPriceLabel: formatRM(spec.fee), unitPrice: spec.fee, quantity: 1, amount: spec.fee, sortOrder: 3 });
      } else if (rnd() < 0.3) {
        items.push({ description: "Material Fee", unitPriceLabel: "RM 650/12", unitPrice: 54, quantity: 1, amount: 54, sortOrder: 2 });
      }

      await prisma.invoice.create({
        data: {
          number: ++number,
          studentId: row.id,
          issueDate: issue,
          dueDate,
          status,
          paidAt,
          paymentMethod: status === "PAID" ? (rnd() < 0.75 ? "Bank Transfer" : "Cash") : null,
          templateKey: "brighthome-classic",
          items: { create: items },
        },
      });

      statusTally[status]++;
      invoiceCount++;
    }
  }

  await prisma.orgSettings.update({ where: { id: 1 }, data: { invoiceCounter: number } });
  console.log(
    `Seeded ${invoiceCount} invoices across 6 months ` +
      `(${statusTally.PAID} paid, ${statusTally.SENT} sent, ${statusTally.DRAFT} draft).`,
  );

  // ── Expenses ──
  if (FEATURES.expenses) {
    let expenseCount = 0;
    for (let monthsAgo = 5; monthsAgo >= 0; monthsAgo--) {
      const base = monthStart(now, monthsAgo);
      // In the current month only the elapsed days exist, so spread across
      // those instead of the full month — otherwise a reset early in the month
      // leaves the "This month" tile reading RM 0.00.
      const lastDay = monthsAgo === 0 ? now.getDate() : 28;
      // Variable costs track enrolment that month, so the early months are lean
      // rather than showing a full centre's running costs against four students.
      const enrolled = created.filter((c) => c.spec.joinedMonthsAgo >= monthsAgo).length;
      const load = Math.max(0.45, enrolled / created.length);
      for (const t of EXPENSE_TEMPLATES) {
        const date = new Date(base);
        date.setDate(1 + Math.floor(rnd() * lastDay));
        if (date > now) continue; // never post an expense in the future
        await prisma.expense.create({
          data: {
            date,
            category: t.category,
            vendor: t.vendor,
            description: t.description,
            // ±8% so monthly totals aren't suspiciously identical.
            amount: Math.round(t.amount * (t.variable ? load : 1) * (0.92 + rnd() * 0.16) * 100) / 100,
            paymentMethod: rnd() < 0.7 ? "Bank Transfer" : "Cash",
          },
        });
        expenseCount++;
      }
    }
    console.log(`Seeded ${expenseCount} expenses across ${EXPENSE_TEMPLATES.length} categories.`);
  }

  // ── Outreach pipeline ──
  if (FEATURES.outreach) {
    if ((await prisma.outreachSector.count()) === 0) {
      await prisma.outreachSector.createMany({
        data: OUTREACH_SECTORS.map((name, index) => ({ name, sortOrder: index + 1 })),
      });
    }
    if ((await prisma.outreachContactMethod.count()) === 0) {
      await prisma.outreachContactMethod.createMany({
        data: OUTREACH_METHODS.map((name, index) => ({ name, sortOrder: index + 1 })),
      });
    }

    const demoUser = await prisma.user.findFirst({
      where: { active: true },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });

    for (let index = 0; index < OUTREACH_PROSPECTS.length; index++) {
      const prospect = OUTREACH_PROSPECTS[index];
      const date = new Date(now);
      date.setDate(now.getDate() - prospect.daysAgo);
      const tracksStatus = !["NEW", "TEXTED"].includes(prospect.status);

      await prisma.outreach.create({
        data: {
          businessName: prospect.business,
          contactName: prospect.contact,
          phone: `011-1100 ${String(1000 + index)}`,
          email: `contact${index + 1}@outreach-demo.example`,
          website: `https://example.com/prospect-${index + 1}`,
          sector: prospect.sector,
          source: prospect.source,
          status: prospect.status,
          remarks: prospect.remarks,
          date,
          contactedById: demoUser?.id,
          createdById: demoUser?.id,
          updatedById: demoUser?.id,
          auditLogs: tracksStatus
            ? {
                create: {
                  oldStatus: "TEXTED",
                  newStatus: prospect.status,
                  changedById: demoUser?.id,
                  createdAt: new Date(date.getTime() + 86400000),
                },
              }
            : undefined,
        },
      });
    }
    console.log(`Seeded ${OUTREACH_PROSPECTS.length} outreach prospects.`);
  }

  if (FEATURES.accounting) {
    // Demo invoices are written directly, so post them to the ledger in one go.
    const { rebuildLedger } = await import("../src/lib/accounting");
    console.log(`Ledger: ${(await rebuildLedger(prisma as never)).entries} journal entries`);
  }

  console.log("\n✓ Demo reset complete.");
}

main()
  .then(() => prisma.$disconnect())
  .catch((err) => {
    console.error(err);
    return prisma.$disconnect().then(() => process.exit(1));
  });
