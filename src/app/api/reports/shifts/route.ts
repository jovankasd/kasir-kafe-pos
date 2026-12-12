import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { fetchOwnerShiftsData } from "@/lib/server-loaders";

export async function GET() {
  const auth = await requireApiProfile(["owner"]);
  if (!auth.ok) return auth.response;

  const { data, error } = await fetchOwnerShiftsData(auth.supabase);
  if (error || !data) {
    return NextResponse.json(
      { error: error ?? "Gagal memuat riwayat shift." },
      { status: 500 }
    );
  }

  return NextResponse.json({ shifts: data });
}
