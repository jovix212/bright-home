import { requireFeature } from "@/config/feature-guards";

export default function OutreachListsLayout({ children }: { children: React.ReactNode }) {
  requireFeature("outreach");
  return children;
}
