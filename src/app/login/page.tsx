import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getOrgSettingsWithoutLogo, appIdentity } from "@/lib/org";
import { APP_DESCRIPTOR } from "@/config/app";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");

  const { appName, appInitials } = appIdentity(await getOrgSettingsWithoutLogo());

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-[var(--background)]">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center h-14 w-14 border-2 border-foreground text-[var(--foreground)] text-2xl font-extrabold">
            {appInitials}
          </div>
          <h1 className="mt-4 text-xl font-semibold text-[var(--foreground)]">{appName}</h1>
          <p className="text-sm text-[var(--muted)]">{APP_DESCRIPTOR}</p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
