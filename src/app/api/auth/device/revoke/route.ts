import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiProfile } from "@/lib/auth/session";
import {
  POS_DEVICE_COOKIE,
  getDeviceTokenHashFromCookie,
} from "@/lib/auth/device";

const revokeSchema = z.object({
  device_id: z.string().uuid("ID perangkat tidak valid."),
});

export async function POST(request: Request) {
  const auth = await requireApiProfile(["owner"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = revokeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Permintaan tidak valid." },
      { status: 400 }
    );
  }

  const currentTokenHash = await getDeviceTokenHashFromCookie();

  const { data, error } = await auth.supabase
    .from("pos_devices")
    .update({ is_active: false })
    .eq("id", parsed.data.device_id)
    .select("id, token_hash")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "Gagal mencabut akses perangkat." },
      { status: 500 }
    );
  }

  const response = NextResponse.json({ ok: true });
  if (currentTokenHash && data.token_hash === currentTokenHash) {
    response.cookies.delete(POS_DEVICE_COOKIE);
  }

  return response;
}
