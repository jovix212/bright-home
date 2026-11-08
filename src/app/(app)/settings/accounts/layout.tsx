import { denyTeacher } from "@/lib/billing-access";
import { requireFeature } from "@/config/feature-guards";

export default async function AccountsSettingsLayout({ children }: { children: React.ReactNode }) {
  await denyTeacher();
  requireFeature("accounting");
  return children;
}
