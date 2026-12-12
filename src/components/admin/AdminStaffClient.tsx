"use client";

import { useCallback, useEffect, useState } from "react";
import { Key, Plus, X } from "@phosphor-icons/react";
import { getInitials } from "@/lib/format";
import type { Profile, UserRole } from "@/lib/types";

interface AdminStaffClientProps {
  currentUserRole: UserRole;
  currentUserId: string;
  initialStaff?: Profile[] | null;
  initialError?: string | null;
}

export function AdminStaffClient({
  currentUserRole,
  currentUserId,
  initialStaff = null,
  initialError = null,
}: AdminStaffClientProps) {
  const [loading, setLoading] = useState(!initialStaff && !initialError);
  const [error, setError] = useState<string | null>(initialError);
  const [staff, setStaff] = useState<Profile[]>(initialStaff ?? []);

  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [newRole, setNewRole] = useState<"cashier" | "admin">("cashier");
  const [pin, setPin] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<Profile | null>(null);
  const [resetPin, setResetPin] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/staff", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat daftar staf.");
        setLoading(false);
        return;
      }
      setStaff(data.staff ?? []);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialStaff || initialError) return;
    loadStaff();
  }, [initialStaff, initialError, loadStaff]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setCreateOpen(false);
        setResetTarget(null);
      }
    }
    if (createOpen || resetTarget) window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [createOpen, resetTarget]);

  async function handleCreateStaff(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);

    try {
      const payload =
        newRole === "cashier"
          ? { full_name: fullName.trim(), role: "cashier", pin }
          : {
              full_name: fullName.trim(),
              role: "admin",
              email: email.trim(),
              password,
            };

      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Gagal menambahkan staf.");
        setSaving(false);
        return;
      }

      setCreateOpen(false);
      setFullName("");
      setPin("");
      setEmail("");
      setPassword("");
      await loadStaff();
    } catch {
      setFormError("Gagal menghubungi server.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(member: Profile) {
    const res = await fetch(`/api/admin/staff/${member.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !member.is_active }),
    });
    if (res.ok) {
      await loadStaff();
    }
  }

  async function handleResetPinSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    setResetting(true);

    try {
      const res = await fetch(`/api/admin/staff/${resetTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: resetPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResetError(data.error ?? "Gagal memperbarui PIN.");
        setResetting(false);
        return;
      }
      setResetTarget(null);
      setResetPin("");
      await loadStaff();
    } catch {
      setResetError("Gagal terhubung ke server.");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-dashed border-border-subtle">
        <div>
          <h1 className="font-display text-2xl font-bold text-text-primary">
            Staf &amp; PIN Kasir
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Kelola akun barista kasir yang masuk menggunakan PIN 4 sampai 6
            digit di tablet kafe.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setCreateOpen(true);
          }}
          className="min-h-11 px-4 rounded-[10px] bg-terracotta text-surface text-sm font-semibold flex items-center gap-2 hover:bg-terracotta-hover transition-colors"
        >
          <Plus size={18} weight="bold" aria-hidden="true" />
          <span>Tambah Staf</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-6 space-y-3">
          <p className="text-sm font-medium text-text-secondary">
            Memuat daftar staf kafe...
          </p>
          <div className="h-16 rounded-lg bg-subtle animate-pulse" />
        </div>
      ) : error ? (
        <div role="alert" className="bg-surface border border-danger rounded-xl p-6">
          <p className="text-sm font-semibold text-danger-text">{error}</p>
          <button
            type="button"
            onClick={loadStaff}
            className="mt-3 min-h-10 px-4 rounded-lg bg-subtle border border-border-strong text-sm font-semibold"
          >
            Muat Ulang
          </button>
        </div>
      ) : staff.length === 0 ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-8 text-center">
          <p className="text-base font-semibold text-text-primary">
            Belum ada data staf terdaftar
          </p>
          <p className="text-sm text-text-secondary mt-1">
            Tambahkan minimal 1 akun kasir agar tablet dapat digunakan di konter.
          </p>
        </div>
      ) : (
        <div className="bg-surface border border-border-subtle rounded-xl divide-y divide-border-subtle">
          {staff.map((member) => {
            const canManage =
              member.role === "cashier" ||
              (currentUserRole === "owner" && member.id !== currentUserId);

            return (
              <div
                key={member.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-lg bg-subtle text-text-primary font-display font-bold text-sm flex items-center justify-center shrink-0">
                    {getInitials(member.full_name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-base text-text-primary truncate">
                        {member.full_name}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-subtle text-text-primary text-xs font-semibold uppercase">
                        {member.role === "cashier"
                          ? "Kasir"
                          : member.role === "admin"
                          ? "Admin"
                          : "Owner"}
                      </span>
                      {!member.is_active && (
                        <span className="px-2 py-0.5 rounded-md bg-danger-tint text-danger-text text-xs font-semibold">
                          Nonaktif
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-secondary mt-0.5 truncate">
                      {member.role === "cashier"
                        ? "Masuk via PIN Tablet"
                        : member.auth_email}
                    </p>
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center gap-2 shrink-0">
                    {member.role === "cashier" && (
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(member);
                          setResetPin("");
                          setResetError(null);
                        }}
                        className="min-h-10 px-3 rounded-lg bg-canvas border border-border-strong text-text-primary text-xs font-semibold flex items-center gap-1.5 hover:bg-subtle"
                      >
                        <Key size={15} aria-hidden="true" />
                        <span>Reset PIN</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleActive(member)}
                      className={`min-h-10 px-3 rounded-lg border text-xs font-semibold ${
                        member.is_active
                          ? "bg-canvas border-border-strong text-text-primary hover:bg-subtle"
                          : "bg-success-tint border-success text-success-text"
                      }`}
                    >
                      {member.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah Staf */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tambah Staf Baru"
          className="fixed inset-0 z-50 bg-text-primary/45 p-4 flex items-center justify-center"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-md bg-surface border border-border-subtle rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-dashed border-border-subtle">
              <h2 className="font-display text-lg font-bold text-text-primary">
                Tambah Akun Staf
              </h2>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setCreateOpen(false)}
                className="w-10 h-10 rounded-lg bg-subtle flex items-center justify-center"
              >
                <X size={18} weight="bold" aria-hidden="true" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-lg bg-danger-tint border border-danger text-danger-text text-sm font-medium"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateStaff} className="space-y-4">
              <div>
                <label
                  htmlFor="staff-name"
                  className="block text-sm font-semibold text-text-primary mb-1"
                >
                  Nama Lengkap Staf
                </label>
                <input
                  id="staff-name"
                  type="text"
                  required
                  placeholder="Nama lengkap barista atau admin"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm"
                />
              </div>

              {currentUserRole === "owner" && (
                <div>
                  <label
                    htmlFor="staff-role"
                    className="block text-sm font-semibold text-text-primary mb-1"
                  >
                    Peran (Role)
                  </label>
                  <select
                    id="staff-role"
                    value={newRole}
                    onChange={(e) =>
                      setNewRole(e.target.value as "cashier" | "admin")
                    }
                    className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm"
                  >
                    <option value="cashier">Kasir / Barista (Login PIN)</option>
                    <option value="admin">Admin Kafe (Login Email)</option>
                  </select>
                </div>
              )}

              {newRole === "cashier" ? (
                <div>
                  <label
                    htmlFor="staff-pin"
                    className="block text-sm font-semibold text-text-primary mb-1"
                  >
                    PIN Kasir (4 sampai 6 digit angka)
                  </label>
                  <input
                    id="staff-pin"
                    type="password"
                    inputMode="numeric"
                    pattern="\d{4,6}"
                    maxLength={6}
                    required
                    placeholder="Contoh: 1234"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                    className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm tabular-nums"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="staff-email"
                      className="block text-sm font-semibold text-text-primary mb-1"
                    >
                      Email Admin
                    </label>
                    <input
                      id="staff-email"
                      type="email"
                      required
                      placeholder="admin@kafeanda.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="staff-pass"
                      className="block text-sm font-semibold text-text-primary mb-1"
                    >
                      Kata Sandi Awal (minimal 8 karakter)
                    </label>
                    <input
                      id="staff-pass"
                      type="password"
                      minLength={8}
                      required
                      placeholder="Minimal 8 karakter"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm"
                    />
                  </div>
                </>
              )}

              <div className="pt-4 border-t border-border-subtle flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-11 px-4 rounded-[10px] bg-subtle border border-border-strong text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-11 px-5 rounded-[10px] bg-terracotta text-surface text-sm font-semibold hover:bg-terracotta-hover disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : "Simpan Akun"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reset PIN */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reset PIN Kasir"
          className="fixed inset-0 z-50 bg-text-primary/45 p-4 flex items-center justify-center"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="w-full max-w-sm bg-surface border border-border-subtle rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-bold text-text-primary mb-1">
              Reset PIN Kasir
            </h2>
            <p className="text-xs text-text-secondary mb-4">
              Atur PIN baru untuk {resetTarget.full_name}
            </p>
            {resetError && (
              <div
                role="alert"
                className="mb-3 p-2.5 rounded-lg bg-danger-tint border border-danger text-danger-text text-xs font-medium"
              >
                {resetError}
              </div>
            )}
            <form onSubmit={handleResetPinSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-pin-input"
                  className="block text-sm font-semibold text-text-primary mb-1"
                >
                  PIN Baru (4 sampai 6 digit angka)
                </label>
                <input
                  id="reset-pin-input"
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4,6}"
                  maxLength={6}
                  required
                  placeholder="Masukkan PIN baru"
                  value={resetPin}
                  onChange={(e) => setResetPin(e.target.value.replace(/\D/g, ""))}
                  className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm tabular-nums"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="min-h-11 px-4 rounded-[10px] bg-subtle border border-border-strong text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="min-h-11 px-4 rounded-[10px] bg-terracotta text-surface text-sm font-semibold"
                >
                  {resetting ? "Menyimpan..." : "Simpan PIN"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
