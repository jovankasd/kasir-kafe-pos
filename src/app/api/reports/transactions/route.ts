import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { getWibTodayString } from "@/lib/format";
import { fetchOwnerTransactionsData } from "@/lib/server-loaders";

export async function GET(request: Request) {
  const auth = await requireApiProfile(["owner"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const today = getWibTodayString();

  const { data, error } = await fetchOwnerTransactionsData(auth.supabase, {
    from: searchParams.get("from") || today,
    to: searchParams.get("to") || today,
    paymentMethod: searchParams.get("payment_method") || "all",
    status: searchParams.get("status") || "all",
  });

  if (error || !data) {
    return NextResponse.json(
      { error: error ?? "Gagal memuat daftar transaksi." },
      { status: error?.includes("Format tanggal") ? 400 : 500 }
    );
  }

  return NextResponse.json({ transactions: data });
}
