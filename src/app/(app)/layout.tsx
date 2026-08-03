import { requireUser } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { Sidebar } from "@/components/Sidebar";
import { Toast } from "@/components/Toast";
import { readFlash } from "@/lib/flash";
import { getOrgSettings, appIdentity } from "@/lib/org";

// NOTE: do not add generateMetadata here. Next evaluates layout metadata during
// the build's page-data pass, where DATABASE_URL may be absent — a getOrgSettings
// call in it hangs the build on every page under this segment. The tab title is
// set statically and client-neutrally in the root layout instead.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const flash = await readFlash();
  const { appName, appInitials } = appIdentity(await getOrgSettings());
  return (
    <div className="flex h-screen overflow-hidden bg-[var(--background)]">
      <Sidebar
        userName={user.name}
        userRole={user.role}
        appName={appName}
        appInitials={appInitials}
        logoutAction={logout}
      />
      <main className="flex-1 min-w-0 overflow-y-auto">
        {children}
      </main>
      <Toast flash={flash} />
    </div>
  );
}
