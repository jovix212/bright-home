import { settingsNavigationItems } from "@/lib/settings-access";
import { SettingsTabs } from "./SettingsTabs";

export async function SettingsNavigation() {
  return <SettingsTabs items={await settingsNavigationItems()} />;
}
