import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/session";
import { getWibTodayString } from "@/lib/format";
import { fetchOwnerSummaryData } from "@/lib/server-loaders";
import { reportPeriodSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const periodParsed = reportPeriodSchema.safeParse(
    searchParams.get("period") ?? "day"
  );
  const period = periodParsed.success ? periodParsed.data : "day";
  const refDate = searchParams.get("date") || getWibTodayString();

  const { data, error } = await fetchOwnerSummaryData(
    auth.supabase,
    period,
    refDate
  );

  if (error || !data) {
    const status = error?.includes("Akses ditolak")
      ? 403
      : error?.includes("Format tanggal")
      ? 400
      : 500;
    return NextResponse.json(
      { error: error ?? "Gagal menghitung ringkasan laporan." },
      { status }
    );
  }

  return NextResponse.json(data);
}
