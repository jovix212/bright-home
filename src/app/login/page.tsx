import { login } from "@/app/actions/auth";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/");
  const params = await searchParams;
  const hasError = params.error === "1";

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-gradient-to-br from-[#E8F8F4] to-white">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl bg-[var(--brand)] text-white text-2xl font-bold shadow-sm">
            BH
          </div>
          <h1 className="mt-4 text-xl font-semibold text-zinc-900">Bright Home</h1>
          <p className="text-sm text-zinc-500">Invoice System</p>
        </div>
        <form
          action={login}
          className="bg-white rounded-xl shadow-sm ring-1 ring-zinc-200 p-6 space-y-4"
        >
          {hasError && (
            <div className="text-sm text-red-700 bg-red-50 ring-1 ring-red-200 rounded-md px-3 py-2">
              Invalid email or password.
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Email</label>
            <input
              name="email"
              type="email"
              required
              defaultValue="owner@brighthome.local"
              className="w-full px-3 py-2 rounded-md ring-1 ring-zinc-300 focus:ring-2 focus:ring-brand focus:outline-none text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Password</label>
            <input
              name="password"
              type="password"
              required
              defaultValue="brighthome"
              className="w-full px-3 py-2 rounded-md ring-1 ring-zinc-300 focus:ring-2 focus:ring-brand focus:outline-none text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-md bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition"
          >
            Sign in
          </button>
          <p className="text-xs text-zinc-400 text-center pt-2">
            Default: owner@brighthome.local / brighthome
          </p>
        </form>
      </div>
    </div>
  );
}
