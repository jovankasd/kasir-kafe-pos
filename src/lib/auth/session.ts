import { cache } from "react";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/lib/types";

/**
 * Memoized per server render pass via React cache() so layout.tsx and nested
 * page.tsx share a single Supabase Auth + profile lookup instead of duplicating RTTs.
 */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select(
      "id, auth_email, full_name, role, is_active, pin_locked_until, created_at"
    )
    .eq("id", user.id)
    .single();

  if (error || !profile || !profile.is_active) return null;
  return profile as Profile;
});

/**
 * Fast session verification for RPC-backed API routes where PostgreSQL
 * SECURITY DEFINER RPCs already enforce get_my_role() / is_owner() atomically.
 */
export async function requireApiSession(): Promise<
  | {
      ok: true;
      userId: string;
      supabase: Awaited<ReturnType<typeof createClient>>;
    }
  | { ok: false; response: NextResponse }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sesi belum aktif. Silakan login terlebih dahulu." },
        { status: 401 }
      ),
    };
  }

  return { ok: true, userId: user.id, supabase };
}

export async function requireApiProfile(allowedRoles?: UserRole[]): Promise<
  | {
      ok: true;
      profile: Profile;
      supabase: Awaited<ReturnType<typeof createClient>>;
    }
  | { ok: false; response: NextResponse }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sesi belum aktif. Silakan login terlebih dahulu." },
        { status: 401 }
      ),
    };
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select(
      "id, auth_email, full_name, role, is_active, pin_locked_until, created_at"
    )
    .eq("id", user.id)
    .single();

  if (error || !profile || !profile.is_active) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Akun tidak ditemukan atau sedang dinonaktifkan." },
        { status: 403 }
      ),
    };
  }

  const typedProfile = profile as Profile;
  if (allowedRoles && !allowedRoles.includes(typedProfile.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Peran akun Anda tidak memiliki akses ke fitur ini." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, profile: typedProfile, supabase };
}
