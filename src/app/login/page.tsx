"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Coffee, SignIn } from "@phosphor-icons/react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cafeName =
    process.env.NEXT_PUBLIC_CAFE_NAME?.trim() || "Kafe Apartemen POS";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.user) {
        setErrorMessage(
          "Email atau kata sandi salah. Periksa kembali kredensial Anda."
        );
        setLoading(false);
        return;
      }

      const { data: profile, error: profileErr } = await supabase
        .from("profiles")
        .select("role, is_active")
        .eq("id", data.user.id)
        .single();

      if (profileErr || !profile || !profile.is_active) {
        await supabase.auth.signOut();
        setErrorMessage("Akun Anda tidak aktif atau belum terdaftar di sistem.");
        setLoading(false);
        return;
      }

      if (profile.role === "owner") {
        router.push("/owner");
      } else if (profile.role === "admin") {
        router.push("/admin/menu");
      } else {
        router.push("/pos");
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Gagal terhubung ke layanan autentikasi."
      );
      setLoading(false);
    }
  }

  return (
    <main className="min-h-dvh bg-canvas px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-md bg-surface border border-border-subtle rounded-xl p-6 sm:p-8">
        <div className="flex items-center gap-3 pb-5 mb-6 border-b border-dashed border-border-subtle">
          <div className="w-11 h-11 rounded-lg bg-espresso text-surface flex items-center justify-center shrink-0">
            <Coffee size={24} weight="bold" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-text-primary">
              {cafeName}
            </h1>
            <p className="text-xs text-text-secondary">
              Masuk sebagai Owner atau Admin Kafe
            </p>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-lg bg-danger-tint border border-danger text-danger-text text-sm font-medium"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-semibold text-text-primary mb-1.5"
            >
              Alamat Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              placeholder="owner@kafeanda.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-12 px-3.5 rounded-lg bg-surface border border-border-strong text-text-primary placeholder:text-text-muted text-base"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-semibold text-text-primary mb-1.5"
            >
              Kata Sandi
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Masukkan kata sandi"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-12 px-3.5 rounded-lg bg-surface border border-border-strong text-text-primary placeholder:text-text-muted text-base"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-12 px-4 rounded-[10px] bg-terracotta text-surface font-semibold text-base flex items-center justify-center gap-2 hover:bg-terracotta-hover disabled:opacity-50 transition-colors"
          >
            <SignIn size={20} weight="bold" aria-hidden="true" />
            <span>{loading ? "Memverifikasi akun..." : "Masuk ke Panel"}</span>
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-border-subtle flex items-center justify-between gap-3 text-sm">
          <span className="text-text-secondary">Bertugas di meja kasir?</span>
          <Link
            href="/pos/pin"
            className="font-semibold text-terracotta hover:text-terracotta-hover underline underline-offset-4"
          >
            Buka Layar PIN Kasir
          </Link>
        </div>
      </div>
    </main>
  );
}
