import { prisma } from "./db";

// Self-healing upsert: ensures orgSettings exists with reasonable defaults
export async function getOrgSettings() {
  return prisma.orgSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      name: "Bright Home",
      tagline: "Daycare Center",
      phone: "012-6034051",
      email: "brightlittlesoul3000@gmail.com",
      address: "4 Jalan Puteri 12/16, Bandar Puteri Puchong",
      bankName: "MAYBANK",
      bankAccountName: "BRIGHT LITTLE SOUL HUB",
      bankAccountNumber: "564249485531",
      primaryColor: "#2EBFA5",
      defaultTemplate: "brighthome-classic",
      invoiceCounter: 459,
      logoUrl: "",
      attentionDays: 7,
    },
  });
}
