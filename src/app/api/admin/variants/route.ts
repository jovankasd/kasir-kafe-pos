import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { modifierGroupUpsertSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requireApiProfile(["admin", "owner"]);
  if (!auth.ok) return auth.response;

  const [groupRes, optRes] = await Promise.all([
    auth.supabase
      .from("modifier_groups")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    auth.supabase
      .from("modifier_options")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  if (groupRes.error || optRes.error) {
    return NextResponse.json(
      { error: "Gagal memuat template grup varian." },
      { status: 500 }
    );
  }

  const groups = (groupRes.data ?? []).map((g) => ({
    ...g,
    options: (optRes.data ?? []).filter((o) => o.group_id === g.id),
  }));

  return NextResponse.json({ groups });
}

export async function POST(request: Request) {
  const auth = await requireApiProfile(["admin", "owner"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = modifierGroupUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data grup varian tidak valid." },
      { status: 400 }
    );
  }

  const { options, ...groupFields } = parsed.data;

  const { data: createdGroup, error } = await auth.supabase
    .from("modifier_groups")
    .insert(groupFields)
    .select("*")
    .single();

  if (error || !createdGroup) {
    return NextResponse.json(
      { error: "Gagal menyimpan grup varian baru." },
      { status: 500 }
    );
  }

  const optionRows = options.map((o, idx) => ({
    group_id: createdGroup.id,
    name: o.name,
    price_delta: o.price_delta,
    is_default: o.is_default,
    is_available: o.is_available,
    sort_order: o.sort_order || idx + 1,
  }));

  const { data: createdOptions, error: optErr } = await auth.supabase
    .from("modifier_options")
    .insert(optionRows)
    .select("*");

  if (optErr) {
    return NextResponse.json(
      { error: "Grup dibuat, tetapi gagal menyimpan opsi variannya." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { group: { ...createdGroup, options: createdOptions ?? [] } },
    { status: 201 }
  );
}
