import { createClient } from "@/lib/supabase/server";
import { fetchAdminMenuData } from "@/lib/server-loaders";
import { AdminMenuClient } from "@/components/admin/AdminMenuClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Kelola Menu & Kategori",
};

export default async function AdminMenuPage() {
  const supabase = await createClient();
  const { data, error } = await fetchAdminMenuData(supabase);

  return <AdminMenuClient initialData={data} initialError={error} />;
}
