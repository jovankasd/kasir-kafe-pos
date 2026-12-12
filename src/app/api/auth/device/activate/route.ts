import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { deviceActivateSchema } from "@/lib/validation";
import {
  POS_DEVICE_COOKIE,
  generateRawDeviceToken,
  hashDeviceToken,
} from "@/lib/auth/device";

export async function POST(request: Request) {
  const auth = await requireApiProfile(["owner"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = deviceActivateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data perangkat tidak valid." },
      { status: 400 }
    );
  }

  const rawToken = generateRawDeviceToken();
  const tokenHash = hashDeviceToken(rawToken);

  const { data, error } = await auth.supabase
    .from("pos_devices")
    .insert({
      device_name: parsed.data.device_name,
      token_hash: tokenHash,
      activated_by: auth.profile.id,
      is_active: true,
    })
    .select("id, device_name, is_active, created_at")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "Gagal mengaktifkan perangkat tablet." },
      { status: 500 }
    );
  }

  const response = NextResponse.json({ device: data }, { status: 201 });
  response.cookies.set(POS_DEVICE_COOKIE, rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  return response;
}
