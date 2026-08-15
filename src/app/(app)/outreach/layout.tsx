import { requireFeature } from "@/config/feature-guards";

export default function OutreachLayout({ children }: { children: React.ReactNode }) {
  requireFeature("outreach");
  return children;
}
