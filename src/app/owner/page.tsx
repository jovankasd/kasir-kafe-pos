import { createClient } from "@/lib/supabase/server";
import { getWibTodayString } from "@/lib/format";
import { fetchOwnerSummaryData } from "@/lib/server-loaders";
import { OwnerDashboardClient } from "@/components/owner/OwnerDashboardClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Ringkasan Owner",
};

export default async function OwnerDashboardPage() {
  const supabase = await createClient();
  const today = getWibTodayString();
  const { data, error } = await fetchOwnerSummaryData(supabase, "day", today);

  return <OwnerDashboardClient initialData={data} initialError={error} />;
}
