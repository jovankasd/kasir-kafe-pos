import Link from "next/link";
import { getCafeName, isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata = {
  title: "Pengaturan Awal",
};

export default function SetupPage() {
  const configured = isSupabaseConfigured();
  const cafeName = getCafeName();

  return (
    <main className="min-h-dvh bg-canvas px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-2xl bg-surface border border-border-subtle rounded-xl p-6 sm:p-8">
        <div className="border-b border-dashed border-border-subtle pb-5 mb-6">
          <p className="font-mono text-xs text-text-secondary mb-2">
            KONFIGURASI SISTEM KASIR
          </p>
          <h1 className="font-display text-2xl font-bold text-text-primary">
            {cafeName}
          </h1>
          <p className="text-sm text-text-secondary mt-2">
            {configured
              ? "Variabel lingkungan Supabase sudah terdeteksi. Anda dapat melanjutkan ke halaman login."
              : "Aplikasi siap dijalankan. Hubungkan proyek Supabase Anda terlebih dahulu agar database, autentikasi, dan penyimpanan bukti QRIS aktif."}
          </p>
        </div>

        <ol className="space-y-4 text-sm text-text-primary">
          <li className="p-4 rounded-lg bg-canvas border border-border-subtle">
            <p className="font-semibold">
              1. Salin berkas .env.example menjadi .env.local
            </p>
            <p className="text-text-secondary mt-1">
              Isi{" "}
              <code className="font-mono text-xs bg-subtle px-1.5 py-0.5 rounded">
                NEXT_PUBLIC_SUPABASE_URL
              </code>
              ,{" "}
              <code className="font-mono text-xs bg-subtle px-1.5 py-0.5 rounded">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>
              ,{" "}
              <code className="font-mono text-xs bg-subtle px-1.5 py-0.5 rounded">
                SUPABASE_SERVICE_ROLE_KEY
              </code>
              , dan{" "}
              <code className="font-mono text-xs bg-subtle px-1.5 py-0.5 rounded">
                PIN_AUTH_SECRET
              </code>
              .
            </p>
          </li>

          <li className="p-4 rounded-lg bg-canvas border border-border-subtle">
            <p className="font-semibold">
              2. Jalankan migrasi SQL di Supabase SQL Editor
            </p>
            <p className="text-text-secondary mt-1">
              Eksekusi berurutan:{" "}
              <code className="font-mono text-xs bg-subtle px-1.5 py-0.5 rounded">
                supabase/migrations/0001_initial_schema.sql
              </code>
              ,{" "}
              <code className="font-mono text-xs bg-subtle px-1.5 py-0.5 rounded">
                0002_rls_and_storage.sql
              </code>
              ,{" "}
              <code className="font-mono text-xs bg-subtle px-1.5 py-0.5 rounded">
                0003_rpcs.sql
              </code>
              , lalu opsional{" "}
              <code className="font-mono text-xs bg-subtle px-1.5 py-0.5 rounded">
                supabase/seed.sql
              </code>
              .
            </p>
          </li>

          <li className="p-4 rounded-lg bg-canvas border border-border-subtle">
            <p className="font-semibold">
              3. Buat akun Owner pertama & aktifkan tablet kasir
            </p>
            <p className="text-text-secondary mt-1">
              Tambahkan user pertama di Supabase Authentication, masukkan
              barisnya ke tabel{" "}
              <code className="font-mono text-xs bg-subtle px-1.5 py-0.5 rounded">
                public.profiles
              </code>{" "}
              dengan <code className="font-mono text-xs">role = &apos;owner&apos;</code>,
              lalu login melalui halaman Owner untuk memasangkan tablet kasir.
            </p>
          </li>
        </ol>

        <div className="mt-6 pt-5 border-t border-border-subtle flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex items-center justify-center min-h-12 px-5 rounded-[10px] bg-terracotta text-surface font-semibold text-sm hover:bg-terracotta-hover active:translate-y-px transition-colors"
          >
            Lanjut ke Halaman Login
          </Link>
          <Link
            href="/pos/pin"
            className="inline-flex items-center justify-center min-h-12 px-5 rounded-[10px] bg-subtle text-text-primary border border-border-strong font-semibold text-sm hover:bg-border-subtle transition-colors"
          >
            Buka Layar PIN Kasir
          </Link>
        </div>
      </div>
    </main>
  );
}
