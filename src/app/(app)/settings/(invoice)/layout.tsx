import { PageHeader } from "@/components/PageHeader";
import { SettingsTabs } from "@/components/SettingsTabs";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Organisation details, line item presets, and how your documents look."
      />
      <SettingsTabs />
      <div className="px-4 md:px-10 pb-12 max-w-5xl mx-auto">{children}</div>
    </>
  );
}
