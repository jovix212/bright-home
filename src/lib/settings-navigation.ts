import type { NavigationItem, NavigationFeatures } from "./workspace-navigation";

export type SettingsAccess = {
  userRole: string;
  canManageFees: boolean;
  canManagePresets: boolean;
  canEditOutreach: boolean;
  canViewAudit?: boolean;
};

/** Navigation only; the existing page/action guards remain authoritative. */
export function settingsNavigation(access: SettingsAccess, features: NavigationFeatures): NavigationItem[] {
  if (access.userRole === "TEACHER") return [];
  const items: NavigationItem[] = [];
  if (access.userRole === "OWNER") items.push({ href: "/settings/org", label: "Organisation", icon: "org" });
  if (features.tuitionBilling && access.canManageFees) items.push({ href: "/settings/subject-fees", label: "Subject fees", icon: "listitems" });
  if (features.invoicing && access.canManagePresets) items.push({ href: "/settings/presets", label: "Extra charges", icon: "listitems" });
  if (features.expenses && access.canManagePresets) items.push({ href: "/settings/expense-categories", label: "Expense categories", icon: "tags" });
  if (features.outreach && access.canEditOutreach) items.push({ href: "/settings/outreach-lists", label: "Outreach lists", icon: "outreach" });
  if (access.userRole === "OWNER" && features.invoicing) items.push({ href: "/settings/preview", label: "Document preview", icon: "templates" });
  if (access.userRole === "OWNER" && features.announcements) items.push({ href: "/settings/telegram", label: "Telegram", icon: "telegram" });
  if (access.userRole === "OWNER" && features.accounting) items.push({ href: "/settings/accounts", label: "Accounts", icon: "ledger" });
  if (access.userRole === "OWNER") items.push({ href: "/admin/users", label: "Access", icon: "usermgmt" });
  if (access.userRole === "OWNER" || access.canViewAudit) items.push({ href: "/activity", label: "Activity log", icon: "reports" });
  return items;
}
