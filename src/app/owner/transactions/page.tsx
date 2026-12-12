import { createClient } from "@/lib/supabase/server";
import { getWibTodayString } from "@/lib/format";
import { fetchOwnerTransactionsData } from "@/lib/server-loaders";
import { OwnerTransactionsClient } from "@/components/owner/OwnerTransactionsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Riwayat Transaksi & Bukti QRIS",
};

export default async function OwnerTransactionsPage() {
  const supabase = await createClient();
  const today = getWibTodayString();
  const { data, error } = await fetchOwnerTransactionsData(supabase, {
    from: today,
    to: today,
    paymentMethod: "all",
    status: "all",
  });

  return (
    <OwnerTransactionsClient
      initialDate={today}
      initialTransactions={data}
      initialError={error}
    />
  );
}
