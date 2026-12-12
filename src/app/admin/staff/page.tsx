import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fetchAdminStaffData } from "@/lib/server-loaders";
import { AdminStaffClient } from "@/components/admin/AdminStaffClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Staf & PIN Kasir",
};

export default async function AdminStaffPage() {
  const [profile, supabase] = await Promise.all([
    getCurrentProfile(),
    createClient(),
  ]);
  if (!profile) redirect("/login");

  const { data, error } = await fetchAdminStaffData(supabase);

  return (
    <AdminStaffClient
      currentUserRole={profile.role}
      currentUserId={profile.id}
      initialStaff={data}
      initialError={error}
    />
  );
}
