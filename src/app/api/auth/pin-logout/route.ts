import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  // Intentionally preserves pos_device_token cookie so the cafe tablet stays paired
  return NextResponse.json({ ok: true });
}
