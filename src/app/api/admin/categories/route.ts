import { NextResponse } from "next/server";
import { requireApiProfile } from "@/lib/auth/session";
import { categoryUpsertSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requireApiProfile(["cashier", "admin", "owner"]);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("categories")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json(
      { error: "Gagal memuat daftar kategori." },
      { status: 500 }
    );
  }

  return NextResponse.json({ categories: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireApiProfile(["admin", "owner"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = categoryUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data kategori tidak valid." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("categories")
    .insert(parsed.data)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "Gagal menyimpan kategori baru." },
      { status: 500 }
    );
  }

  return NextResponse.json({ category: data }, { status: 201 });
}
