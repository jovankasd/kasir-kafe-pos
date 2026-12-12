import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/session";
import { fetchPosBootstrap } from "@/lib/server-loaders";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { data, error } = await fetchPosBootstrap(auth.supabase);
  if (error || !data) {
    const status = error?.includes("dinonaktifkan") ? 403 : 500;
    return NextResponse.json(
      { error: error ?? "Gagal memuat data awal layar kasir." },
      { status }
    );
  }

  return NextResponse.json(data);
}
