import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fetchPosBootstrap } from "@/lib/server-loaders";
import { PosWorkspace } from "@/components/pos/PosWorkspace";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Layar Kasir",
};

export default async function PosPage() {
  const supabase = await createClient();
  const { data, error } = await fetchPosBootstrap(supabase);

  if (error && error.includes("Sesi tidak valid")) {
    redirect("/pos/pin");
  }

  return <PosWorkspace initialData={data} initialError={error} />;
}
