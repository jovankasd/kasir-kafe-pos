import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { getDeviceTokenHashFromCookie } from "@/lib/auth/device";

export async function GET() {
  const auth = await requireApiProfile(["owner"]);
  if (!auth.ok) return auth.response;

  const currentTokenHash = await getDeviceTokenHashFromCookie();

  const { data, error } = await auth.supabase
    .from("pos_devices")
    .select("id, device_name, token_hash, is_active, last_seen_at, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat daftar perangkat tablet." },
      { status: 500 }
    );
  }

  const devices = (data ?? []).map((d) => ({
    id: d.id,
    device_name: d.device_name,
    is_active: d.is_active,
    last_seen_at: d.last_seen_at,
    created_at: d.created_at,
    is_current_device: currentTokenHash ? d.token_hash === currentTokenHash : false,
  }));

  return NextResponse.json({ devices });
}
