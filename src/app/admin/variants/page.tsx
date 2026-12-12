import { createClient } from "@/lib/supabase/server";
import { fetchAdminVariantsData } from "@/lib/server-loaders";
import { AdminVariantsClient } from "@/components/admin/AdminVariantsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Template Grup Varian",
};

export default async function AdminVariantsPage() {
  const supabase = await createClient();
  const { data, error } = await fetchAdminVariantsData(supabase);

  return <AdminVariantsClient initialGroups={data} initialError={error} />;
}
