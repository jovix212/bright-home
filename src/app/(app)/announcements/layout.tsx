import { denyTeacher } from "@/lib/billing-access";
import { requireFeature } from "@/config/feature-guards";

export default async function AnnouncementsLayout({ children }: { children: React.ReactNode }) {
  await denyTeacher();
  requireFeature("announcements");
  return children;
}
