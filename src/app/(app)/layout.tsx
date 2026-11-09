import { hasPermission, requireUser } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { Sidebar } from "@/components/Sidebar";
import { Toast } from "@/components/Toast";
import { readFlash } from "@/lib/flash";
import { getOrgSettingsWithoutLogo, appIdentity } from "@/lib/org";
import { prisma } from "@/lib/db";
import { FEATURES } from "@/config/features";
import { Suspense } from "react";
import { settingsNavigationItems } from "@/lib/settings-access";
import { IdleLogout } from "@/components/IdleLogout";
import { TableCardLabels } from "@/components/TableCardLabels";

// NOTE: do not add generateMetadata here. Next evaluates layout metadata during
// the build's page-data pass, where DATABASE_URL may be absent — a getOrgSettings
// call in it hangs the build on every page under this segment. The tab title is
// set statically and client-neutrally in the root layout instead.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const canViewOutreach = await hasPermission(user, "outreach.view");
  const canIssueMonthlyInvoices = await hasPermission(user, "invoice.monthly.create");
  const ownTeacher = FEATURES.teachers && user.role === "TEACHER" ? await prisma.teacher.findUnique({ where: { userId: user.id }, select: { id: true, name: true } }) : null;
  const canViewTeachers = FEATURES.teachers && (user.role === "TEACHER" ? Boolean(ownTeacher) : await hasPermission(user, "teacher.view"));
  const canManageTeachers = canViewTeachers && user.role !== "TEACHER" && await hasPermission(user, "teacher.assign");
  const canViewOutstanding = FEATURES.studentAccounts && (await hasPermission(user, "student.outstanding.view") || (user.role !== "TEACHER" && (await hasPermission(user, "account.manage") || await hasPermission(user, "report.view"))));
  const canViewReports = FEATURES.reports && user.role !== "TEACHER" && await hasPermission(user, "report.view");
  const canRecordPayments = FEATURES.studentAccounts && user.role !== "TEACHER" && await hasPermission(user, "account.manage");
  const canSendAnnouncements = FEATURES.announcements && user.role !== "TEACHER" && await hasPermission(user, "announcement.send");
  const flash = await readFlash();
  const org = await getOrgSettingsWithoutLogo();
  const { appName, appInitials } = appIdentity(org);
  return (
    <div className="bh-app-shell flex h-screen overflow-hidden bg-[var(--background)]">
      <Suspense fallback={<div className="bh-sidebar-slot bh-no-print" />}><Sidebar
        userId={user.id}
        userName={ownTeacher?.name ?? user.name}
        userRole={user.role}
        appName={appName}
        appInitials={appInitials}
        logoutAction={logout}
        canViewOutreach={canViewOutreach}
        canIssueMonthlyInvoices={canIssueMonthlyInvoices}
        canViewTeachers={canViewTeachers}
        canManageTeachers={canManageTeachers}
        canViewReports={canViewReports}
        canViewOutstanding={canViewOutstanding}
        canRecordPayments={canRecordPayments}
        canSendAnnouncements={canSendAnnouncements}
        settingsItems={await settingsNavigationItems(user)}
        teacherId={ownTeacher?.id}
      /></Suspense>
      <main className="bh-app-main flex-1 min-w-0 overflow-y-auto">
        {children}
      </main>
      <Toast flash={flash} />
      <IdleLogout minutes={org.idleLogoutMinutes} action={logout} />
      <TableCardLabels />
    </div>
  );
}
