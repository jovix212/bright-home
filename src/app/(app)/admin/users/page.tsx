import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { createUser, updateUser, deleteUser, updateRolePermissions } from "@/app/actions/users";

export default async function UsersPage() {
  const currentUser = await requireAdmin();

  const [users, allPermissions, staffPerms] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.permission.findMany({ where: { adminOnly: false }, orderBy: [{ category: "asc" }, { sortOrder: "asc" }] }),
    prisma.rolePermission.findMany({ where: { role: "STAFF" }, select: { permissionId: true } }),
  ]);

  const staffPermIds = new Set(staffPerms.map((rp) => rp.permissionId));
  const categories = Array.from(new Set(allPermissions.map((p) => p.category)));

  return (
    <>
      <PageHeader title="Users & Permissions" />

      <div className="px-10 pb-12 max-w-3xl space-y-10">
        {/* ── User list ── */}
        <section>
          <h2 className="text-sm font-semibold text-[var(--foreground)] mb-3">All Users</h2>
          <div className="space-y-2">
            {users.map((u) => (
              <details key={u.id} className="group rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)]">
                <summary className="flex items-center gap-3 px-4 py-3 cursor-pointer list-none">
                  <div className="h-8 w-8 rounded-full bg-[var(--brand-soft)] flex items-center justify-center text-[var(--brand-dark)] font-semibold text-sm shrink-0">
                    {u.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[var(--foreground)] truncate">{u.name}</p>
                    <p className="text-xs text-[var(--muted)] truncate">{u.email}</p>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    u.role === "OWNER"
                      ? "bg-[var(--brand-soft)] text-[var(--brand-dark)]"
                      : "bg-[var(--surface-soft)] text-[var(--muted)]"
                  }`}>
                    {u.role === "OWNER" ? "Owner" : "Staff"}
                  </span>
                  {!u.active && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-600 font-medium">Inactive</span>
                  )}
                </summary>

                <div className="px-4 pb-4 pt-3 border-t border-[var(--border)] space-y-3">
                  <form action={updateUser} className="space-y-3">
                    <input type="hidden" name="id" value={u.id} />
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[var(--muted)] mb-1">Name</label>
                        <input name="name" defaultValue={u.name} required
                          className="w-full px-3 py-1.5 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]" />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--muted)] mb-1">Role</label>
                        <select name="role" defaultValue={u.role}
                          className="w-full px-3 py-1.5 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]">
                          <option value="OWNER">Owner</option>
                          <option value="STAFF">Staff</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[var(--muted)] mb-1">New Password <span className="text-[var(--muted-soft)]">(leave blank to keep)</span></label>
                        <input name="password" type="password" placeholder="••••••"
                          className="w-full px-3 py-1.5 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]" />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--muted)] mb-1">Status</label>
                        <select name="active" defaultValue={String(u.active)}
                          className="w-full px-3 py-1.5 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]">
                          <option value="true">Active</option>
                          <option value="false">Inactive</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="submit"
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition">
                        Save changes
                      </button>
                    </div>
                  </form>
                  {u.id !== currentUser.id && (
                    <form action={deleteUser}>
                      <input type="hidden" name="id" value={u.id} />
                      <button type="submit"
                        className="px-3 py-1.5 text-xs font-medium rounded-lg text-red-600 hover:bg-red-50 ring-1 ring-red-200 transition"
                        onClick={(e) => { if (!confirm(`Delete ${u.name}?`)) e.preventDefault(); }}>
                        Delete user
                      </button>
                    </form>
                  )}
                </div>
              </details>
            ))}
          </div>
        </section>

        {/* ── Add user ── */}
        <section>
          <h2 className="text-sm font-semibold text-[var(--foreground)] mb-3">Add User</h2>
          <form action={createUser} className="rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--muted)] mb-1">Name</label>
                <input name="name" required placeholder="Full name"
                  className="w-full px-3 py-1.5 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]" />
              </div>
              <div>
                <label className="block text-xs text-[var(--muted)] mb-1">Email</label>
                <input name="email" type="email" required placeholder="staff@brighthome.local"
                  className="w-full px-3 py-1.5 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--muted)] mb-1">Password</label>
                <input name="password" type="password" required placeholder="Min 6 characters"
                  className="w-full px-3 py-1.5 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]" />
              </div>
              <div>
                <label className="block text-xs text-[var(--muted)] mb-1">Role</label>
                <select name="role" defaultValue="STAFF"
                  className="w-full px-3 py-1.5 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]">
                  <option value="STAFF">Staff</option>
                  <option value="OWNER">Owner</option>
                </select>
              </div>
            </div>
            <button type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition">
              Create user
            </button>
          </form>
        </section>

        {/* ── Staff permissions ── */}
        {allPermissions.length > 0 && (
          <section>
            <h2 className="text-sm font-semibold text-[var(--foreground)] mb-1">Staff Permissions</h2>
            <p className="text-xs text-[var(--muted)] mb-3">Owners always have full access. Configure what Staff members can do.</p>
            <form action={updateRolePermissions} className="rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] p-5 space-y-5">
              {categories.map((cat) => {
                const perms = allPermissions.filter((p) => p.category === cat);
                return (
                  <div key={cat}>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-soft)] mb-2">
                      {cat}
                    </p>
                    <div className="space-y-2.5">
                      {perms.map((p) => (
                        <label key={p.id} className="flex items-start gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            name="permissions"
                            value={p.key}
                            defaultChecked={staffPermIds.has(p.id)}
                            className="mt-0.5 accent-[var(--brand)]"
                          />
                          <div>
                            <p className="text-sm text-[var(--foreground)]">{p.label}</p>
                            {p.description && (
                              <p className="text-xs text-[var(--muted)]">{p.description}</p>
                            )}
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
              <button type="submit"
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition">
                Save permissions
              </button>
            </form>
          </section>
        )}
      </div>
    </>
  );
}
