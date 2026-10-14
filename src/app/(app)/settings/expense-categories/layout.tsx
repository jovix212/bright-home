import { denyTeacher } from "@/lib/billing-access";
import { requireFeature } from "@/config/feature-guards";

// Pick-and-plug guard: 404s every route in this segment when the module is
// switched off in src/config/features.ts.
export default async function ExpenseCategorySettingsLayout({ children }: { children: React.ReactNode }) {
  await denyTeacher();
  requireFeature("expenses");
  return children;
}
