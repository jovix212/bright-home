import { requireUser } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { Sidebar } from "@/components/Sidebar";
import { Toast } from "@/components/Toast";
import { readFlash } from "@/lib/flash";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const flash = await readFlash();
  return (
    <div className="flex h-screen overflow-hidden bg-[var(--background)]">
      <Sidebar userName={user.name} userRole={user.role} logoutAction={logout} />
      <main className="flex-1 min-w-0 overflow-y-auto">
        {children}
      </main>
      <Toast flash={flash} />
    </div>
  );
}
