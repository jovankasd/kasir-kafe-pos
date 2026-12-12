import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { menuUpsertSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requireApiProfile(["cashier", "admin", "owner"]);
  if (!auth.ok) return auth.response;

  const [catRes, menuRes, groupRes, optRes, linkRes] = await Promise.all([
    auth.supabase
      .from("categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    auth.supabase
      .from("menu_items")
      .select("*")
      .order("is_pinned", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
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
    auth.supabase
      .from("menu_item_modifier_groups")
      .select("*")
      .order("sort_order", { ascending: true }),
  ]);

  if (catRes.error || menuRes.error || groupRes.error || optRes.error || linkRes.error) {
    return NextResponse.json(
      { error: "Gagal memuat data katalog menu." },
      { status: 500 }
    );
  }

  const categoryMap = new Map(
    (catRes.data ?? []).map((c) => [c.id, c.name])
  );

  const optionsByGroup = new Map<string, typeof optRes.data>();
  for (const opt of optRes.data ?? []) {
    const existing = optionsByGroup.get(opt.group_id) ?? [];
    existing.push(opt);
    optionsByGroup.set(opt.group_id, existing);
  }

  const groupMap = new Map(
    (groupRes.data ?? []).map((g) => [
      g.id,
      { ...g, options: optionsByGroup.get(g.id) ?? [] },
    ])
  );

  const groupsByMenu = new Map<string, ReturnType<typeof groupMap.get>[]>();
  for (const link of linkRes.data ?? []) {
    const grp = groupMap.get(link.modifier_group_id);
    if (!grp) continue;
    const list = groupsByMenu.get(link.menu_item_id) ?? [];
    list.push(grp);
    groupsByMenu.set(link.menu_item_id, list);
  }

  const items = (menuRes.data ?? []).map((m) => ({
    ...m,
    category_name: categoryMap.get(m.category_id) ?? "Lainnya",
    modifier_groups: groupsByMenu.get(m.id) ?? [],
  }));

  return NextResponse.json({
    categories: catRes.data ?? [],
    items,
    modifier_groups: Array.from(groupMap.values()),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiProfile(["admin", "owner"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = menuUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data menu tidak valid." },
      { status: 400 }
    );
  }

  const { modifier_group_ids, ...menuPayload } = parsed.data;

  const { data: created, error } = await auth.supabase
    .from("menu_items")
    .insert({
      ...menuPayload,
      image_path: menuPayload.image_path || null,
    })
    .select("*")
    .single();

  if (error || !created) {
    return NextResponse.json(
      { error: "Gagal menambahkan menu baru." },
      { status: 500 }
    );
  }

  if (modifier_group_ids.length > 0) {
    const links = modifier_group_ids.map((groupId, idx) => ({
      menu_item_id: created.id,
      modifier_group_id: groupId,
      sort_order: idx + 1,
    }));
    const { error: linkError } = await auth.supabase
      .from("menu_item_modifier_groups")
      .insert(links);

    if (linkError) {
      return NextResponse.json(
        { error: "Menu dibuat, tetapi gagal menautkan grup varian." },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ item: created }, { status: 201 });
}
