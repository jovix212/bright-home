import { requireUser, hasPermission } from "./auth";
import { FEATURES } from "@/config/features";
import { settingsNavigation } from "./settings-navigation";

/** Server-owned actor only. No account, grant or other private fields in the DTO. */
export async function settingsNavigationItems(actor?: { id: string; role: string }) {
  const user = actor ?? await requireUser();
  if (user.role === "TEACHER") return [];
  const [canManageFees, canManagePresets, canEditOutreach, canViewAudit] = await Promise.all([
    hasPermission(user, "fee.manage"),
    hasPermission(user, "preset.manage"),
    hasPermission(user, "outreach.edit"),
    hasPermission(user, "audit.view"),
  ]);
  return settingsNavigation({ userRole: user.role, canManageFees, canManagePresets, canEditOutreach, canViewAudit }, FEATURES);
}
