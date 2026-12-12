import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { OwnerAdminShell } from "@/components/shell/OwnerAdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect("/login");
  }
  if (profile.role !== "admin" && profile.role !== "owner") {
    redirect("/pos");
  }

  return (
    <OwnerAdminShell role={profile.role} fullName={profile.full_name}>
      {children}
    </OwnerAdminShell>
  );
}
