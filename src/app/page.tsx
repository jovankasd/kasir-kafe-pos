import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getCurrentProfile } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!isSupabaseConfigured()) {
    redirect("/setup");
  }

  const profile = await getCurrentProfile();
  if (!profile) {
    redirect("/login");
  }

  if (profile.role === "owner") {
    redirect("/owner");
  }
  if (profile.role === "admin") {
    redirect("/admin/menu");
  }
  redirect("/pos");
}
