import { denyTeacher } from "@/lib/billing-access";
import { PageHeader } from "@/components/PageHeader";
import { SettingsNavigation } from "@/components/SettingsNavigation";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await denyTeacher();
  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Manage the centre's configuration and access."
      />
      <SettingsNavigation />
      <div className="ops-page">{children}</div>
    </>
  );
}
