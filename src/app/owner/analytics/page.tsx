import { createClient } from "@/lib/supabase/server";
import { getWibTodayString } from "@/lib/format";
import { fetchOwnerAnalyticsData } from "@/lib/server-loaders";
import { OwnerAnalyticsClient } from "@/components/owner/OwnerAnalyticsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Analisis Penjualan",
};

export default async function OwnerAnalyticsPage() {
  const supabase = await createClient();
  const today = getWibTodayString();
  const { data, error } = await fetchOwnerAnalyticsData(
    supabase,
    "week",
    today
  );

  return <OwnerAnalyticsClient initialData={data} initialError={error} />;
}
