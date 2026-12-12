import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDeviceTokenHashFromCookie } from "@/lib/auth/device";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Konfigurasi Supabase belum selesai." },
      { status: 503 }
    );
  }

  const tokenHash = await getDeviceTokenHashFromCookie();
  if (!tokenHash) {
    return NextResponse.json({ paired: false, cashiers: [] });
  }

  try {
    const admin = createAdminClient();
    const { data: device } = await admin
      .from("pos_devices")
      .select("id, device_name")
      .eq("token_hash", tokenHash)
      .eq("is_active", true)
      .maybeSingle();

    if (!device) {
      return NextResponse.json({ paired: false, cashiers: [] });
    }

    const { data: cashiers, error } = await admin.rpc("get_device_cashiers", {
      p_token_hash: tokenHash,
    });

    if (error) {
      return NextResponse.json(
        { error: "Gagal memuat daftar kasir perangkat." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      paired: true,
      device_name: device.device_name,
      cashiers: cashiers ?? [],
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memeriksa pairing perangkat.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
