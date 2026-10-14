import { denyTeacher } from "@/lib/billing-access";
import { requireFeature } from "@/config/feature-guards";

export default async function OutreachListsLayout({ children }: { children: React.ReactNode }) {
  await denyTeacher();
  requireFeature("outreach");
  return children;
}
