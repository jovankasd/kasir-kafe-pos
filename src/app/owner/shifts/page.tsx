import { createClient } from "@/lib/supabase/server";
import { fetchOwnerShiftsData } from "@/lib/server-loaders";
import { OwnerShiftsClient } from "@/components/owner/OwnerShiftsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Riwayat Shift",
};

export default async function OwnerShiftsPage() {
  const supabase = await createClient();
  const { data, error } = await fetchOwnerShiftsData(supabase);

  return <OwnerShiftsClient initialShifts={data} initialError={error} />;
}
