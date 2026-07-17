import { requireFeature } from "@/config/feature-guards";

// Pick-and-plug guard: 404s every route in this segment when the module is
// switched off in src/config/features.ts.
export default function TemplateSettingsLayout({ children }: { children: React.ReactNode }) {
  requireFeature("invoicing");
  return children;
}
