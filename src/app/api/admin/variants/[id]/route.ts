import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { modifierGroupUpsertSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiProfile(["admin", "owner"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = modifierGroupUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data grup varian tidak valid." },
      { status: 400 }
    );
  }

  const { options, ...groupFields } = parsed.data;

  const { data: updatedGroup, error: groupErr } = await auth.supabase
    .from("modifier_groups")
    .update(groupFields)
    .eq("id", id)
    .select("*")
    .single();

  if (groupErr || !updatedGroup) {
    return NextResponse.json(
      { error: "Gagal memperbarui grup varian." },
      { status: 500 }
    );
  }

  await auth.supabase.from("modifier_options").delete().eq("group_id", id);

  const optionRows = options.map((o, idx) => ({
    group_id: id,
    name: o.name,
    price_delta: o.price_delta,
    is_default: o.is_default,
    is_available: o.is_available,
    sort_order: o.sort_order || idx + 1,
  }));

  const { data: updatedOpts, error: optErr } = await auth.supabase
    .from("modifier_options")
    .insert(optionRows)
    .select("*");

  if (optErr) {
    return NextResponse.json(
      { error: "Gagal memperbarui daftar opsi varian." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    group: { ...updatedGroup, options: updatedOpts ?? [] },
  });
}
