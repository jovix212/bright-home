import { denyTeacher } from "@/lib/billing-access";
import { requireFeature } from "@/config/feature-guards";

export default async function TelegramSettingsLayout({ children }: { children: React.ReactNode }) {
  await denyTeacher();
  requireFeature("announcements");
  return children;
}
