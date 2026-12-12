import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiProfile } from "@/lib/auth/session";
import { menuUpsertSchema } from "@/lib/validation";

const availabilitySchema = z.object({
  is_available: z.boolean(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiProfile(["cashier", "admin", "owner"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);

  // Cashier can only toggle availability via secure RPC
  if (auth.profile.role === "cashier") {
    const parsedAvail = availabilitySchema.safeParse(body);
    if (!parsedAvail.success) {
      return NextResponse.json(
        { error: "Kasir hanya dapat mengubah status Habis/Tersedia." },
        { status: 403 }
      );
    }

    const { data, error } = await auth.supabase.rpc(
      "toggle_menu_availability",
      {
        p_menu_item_id: id,
        p_is_available: parsedAvail.data.is_available,
      }
    );

    if (error) {
      return NextResponse.json(
        { error: error.message || "Gagal memperbarui status stok menu." },
        { status: 400 }
      );
    }
    return NextResponse.json({ item: data });
  }

  const parsed = menuUpsertSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pembaruan menu tidak valid." },
      { status: 400 }
    );
  }

  const { modifier_group_ids, ...menuFields } = parsed.data;

  if (Object.keys(menuFields).length > 0) {
    const { error: updateErr } = await auth.supabase
      .from("menu_items")
      .update(menuFields)
      .eq("id", id);

    if (updateErr) {
      return NextResponse.json(
        { error: "Gagal memperbarui detail menu." },
        { status: 500 }
      );
    }
  }

  if (modifier_group_ids !== undefined) {
    await auth.supabase
      .from("menu_item_modifier_groups")
      .delete()
      .eq("menu_item_id", id);

    if (modifier_group_ids.length > 0) {
      const links = modifier_group_ids.map((groupId, idx) => ({
        menu_item_id: id,
        modifier_group_id: groupId,
        sort_order: idx + 1,
      }));
      const { error: linkErr } = await auth.supabase
        .from("menu_item_modifier_groups")
        .insert(links);

      if (linkErr) {
        return NextResponse.json(
          { error: "Gagal memperbarui tautan grup varian menu." },
          { status: 500 }
        );
      }
    }
  }

  const { data: updated } = await auth.supabase
    .from("menu_items")
    .select("*")
    .eq("id", id)
    .single();

  return NextResponse.json({ item: updated });
}
