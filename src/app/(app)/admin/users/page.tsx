import { StaffPermissionEditor } from "@/components/operations/StaffPermissionEditor";
import { DEFAULT_PERMISSIONS } from "@/lib/permission-registry";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { ConfirmSubmit } from "@/components/ConfirmDialog";
import { deleteUser } from "@/app/actions/users";
import { UserCreateForm } from "./UserCreateForm";
import { UserEditForm } from "./UserEditForm";
import { TeacherBillingAccessForm } from "@/components/TeacherBillingAccessForm";
import { FEATURES } from "@/config/features";
import { SettingsNavigation } from "@/components/SettingsNavigation";
import { signInName } from "@/lib/teacher-code";

export default async function UsersPage() {
  const currentUser = await requireAdmin();

  const [users, allPermissions, staffPerms] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: "asc" }, include: { permissions: { include: { permission: true } }, billingStudents: true, teacherProfile: FEATURES.teachers ? { select: { id: true, name: true } } : false } }),
    prisma.permission.findMany({ where: { adminOnly: false, key: { in: DEFAULT_PERMISSIONS.map(p => p.key) } }, orderBy: [{ category: "asc" }, { sortOrder: "asc" }] }),
    prisma.rolePermission.findMany({ where: { role: "STAFF" }, select: { permissionId: true } }),
  ]);

  const billingStudents = FEATURES.tuitionBilling && !FEATURES.teachers ? await prisma.student.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [];
  const staffPermIds = new Set(staffPerms.map((rp) => rp.permissionId));


  return (
    <>
      <PageHeader wide title="Users & permissions" actions={FEATURES.teachers ? <Link className="ops-button-secondary" href="/teachers?add=1#add-teacher">Add teacher</Link> : undefined} />
      <SettingsNavigation />

      <div className="ops-page"><div className="space-y-8">
        {/* ── User list ── */}
        <section>
          <h2 className="text-sm font-semibold text-[var(--foreground)] mb-3">All users</h2>
          <div className="space-y-2">
            {users.map((u) => (
              <details key={u.id} className="group rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)]">
                <summary className="flex items-center gap-3 px-4 py-3 cursor-pointer list-none">
                  <div className="h-8 w-8 rounded-full bg-[var(--brand-soft)] flex items-center justify-center text-[var(--brand-dark)] font-semibold text-sm shrink-0">
                    {(u.teacherProfile?.name ?? u.name).charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[var(--foreground)] truncate">{u.teacherProfile?.name ?? u.name}</p>
                    <p className="text-xs text-[var(--muted)] truncate">{signInName(u.email)}</p>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    u.role === "OWNER"
                      ? "bg-[var(--brand-soft)] text-[var(--brand-dark)]"
                      : "bg-[var(--surface-soft)] text-[var(--muted)]"
                  }`}>
                    {u.role === "OWNER" ? "Super Admin" : u.role === "TEACHER" ? "Teacher" : "Staff"}
                  </span>
                  {!u.active && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-600 font-medium">{u.role === "TEACHER" ? "Sign-in blocked" : "Inactive"}</span>
                  )}
                </summary>

                <div className="px-4 pb-4 pt-3 border-t border-[var(--border)] space-y-3">
                  {FEATURES.teachers && (u.role === "TEACHER" || u.teacherProfile) ? <div className="space-y-3"><p className="text-sm text-muted">Teacher details, sign-in and billing access are managed in one place.</p><Link className="ops-button-secondary" href={u.teacherProfile ? `/teachers/${u.teacherProfile.id}?tab=access` : `/teachers?account=${u.id}#add-teacher`}>{u.teacherProfile ? "Manage teacher" : "Complete teacher setup"}</Link></div> : <>
                  <UserEditForm user={{ id: u.id, name: u.name, role: u.role, active: u.active }} self={u.id === currentUser.id} />
                  {FEATURES.tuitionBilling && !FEATURES.teachers && u.role === "TEACHER" && <TeacherBillingAccessForm key={u.id} userId={u.id} keys={u.permissions.map(g => g.permission.key)} assignedIds={u.billingStudents.map(a => a.studentId)} students={billingStudents} />}
                  {u.id !== currentUser.id && <form action={deleteUser}><input type="hidden" name="id" value={u.id} /><ConfirmSubmit message={`Delete ${u.name}? This cannot be undone.`} confirmLabel="Delete user" className="px-3 py-1.5 text-xs font-medium rounded-lg text-red-600 hover:bg-red-50 ring-1 ring-red-200 transition">Delete user</ConfirmSubmit></form>}
                  </>}
                </div>
              </details>
            ))}
          </div>
        </section>

        {/* ── Add user ── */}
        <section>
          <h2 className="text-sm font-semibold text-[var(--foreground)] mb-3">{FEATURES.teachers ? "Add owner or staff" : "Add user"}</h2>
          <UserCreateForm />
        </section>

        {/* ── Staff permissions ── */}
        {allPermissions.length > 0 && (
          <section>
            <h2 className="text-sm font-semibold text-[var(--foreground)] mb-1">Staff permissions</h2>
            <p className="text-xs text-[var(--muted)] mb-3">Super Admins always have full access. Configure what Staff members can do.</p>
            <div className="ops-card p-4 text-sm space-y-2 mb-4"><p><strong>Super Admin:</strong> full access, including account and permission management.</p><p><strong>Staff:</strong> shared permissions configured below, checked again when saving changes.</p><p><strong>Teachers:</strong> their own teaching and pay only. Optional invoice access stays in that teacher’s Sign-in & billing section.</p></div>
            <p className="bh-phone-only ops-banner" data-tone="info">Staff permissions are a long list of switches, so they’re best set on a computer.</p>
            <div className="bh-desk-only"><StaffPermissionEditor permissions={allPermissions} granted={allPermissions.filter(p => staffPermIds.has(p.id)).map(p => p.key)} /></div>
          </section>
        )}
      </div></div>
    </>
  );
}
