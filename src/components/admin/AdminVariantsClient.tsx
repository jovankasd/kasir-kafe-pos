"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash, X } from "@phosphor-icons/react";
import { formatRupiah } from "@/lib/format";
import type { ModifierGroup, SelectionType } from "@/lib/types";

interface DraftOption {
  name: string;
  price_delta: number;
  is_default: boolean;
  is_available: boolean;
}

interface AdminVariantsClientProps {
  initialGroups?: ModifierGroup[] | null;
  initialError?: string | null;
}

export function AdminVariantsClient({
  initialGroups = null,
  initialError = null,
}: AdminVariantsClientProps = {}) {
  const [loading, setLoading] = useState(!initialGroups && !initialError);
  const [error, setError] = useState<string | null>(initialError);
  const [groups, setGroups] = useState<ModifierGroup[]>(initialGroups ?? []);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ModifierGroup | null>(null);
  const [groupName, setGroupName] = useState("");
  const [selectionType, setSelectionType] = useState<SelectionType>("single");
  const [isRequired, setIsRequired] = useState(true);
  const [options, setOptions] = useState<DraftOption[]>([
    { name: "", price_delta: 0, is_default: true, is_available: true },
  ]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/variants", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat template varian.");
        setLoading(false);
        return;
      }
      setGroups(data.groups ?? []);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialGroups || initialError) return;
    loadGroups();
  }, [initialGroups, initialError, loadGroups]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setModalOpen(false);
    }
    if (modalOpen) window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [modalOpen]);

  function openNewModal() {
    setEditingGroup(null);
    setGroupName("");
    setSelectionType("single");
    setIsRequired(true);
    setOptions([
      { name: "Ice", price_delta: 0, is_default: true, is_available: true },
      { name: "Hot", price_delta: 0, is_default: false, is_available: true },
    ]);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(group: ModifierGroup) {
    setEditingGroup(group);
    setGroupName(group.name);
    setSelectionType(group.selection_type);
    setIsRequired(group.is_required);
    setOptions(
      group.options.map((o) => ({
        name: o.name,
        price_delta: o.price_delta,
        is_default: o.is_default,
        is_available: o.is_available,
      }))
    );
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const cleanedOptions = options
      .map((o, idx) => ({
        name: o.name.trim(),
        price_delta: Math.max(0, Math.round(Number(o.price_delta) || 0)),
        is_default: o.is_default,
        is_available: o.is_available,
        sort_order: idx + 1,
      }))
      .filter((o) => o.name.length > 0);

    if (cleanedOptions.length === 0) {
      setFormError("Tambahkan minimal 1 opsi varian.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: groupName.trim(),
        selection_type: selectionType,
        is_required: isRequired,
        is_active: true,
        options: cleanedOptions,
      };
      const url = editingGroup
        ? `/api/admin/variants/${editingGroup.id}`
        : "/api/admin/variants";
      const method = editingGroup ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Gagal menyimpan grup varian.");
        setSaving(false);
        return;
      }

      setModalOpen(false);
      await loadGroups();
    } catch {
      setFormError("Gagal terhubung ke server.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-dashed border-border-subtle">
        <div>
          <h1 className="font-display text-2xl font-bold text-text-primary">
            Template Grup Varian
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Buat template opsi seperti Suhu, Tingkat Gula, atau Tambahan agar
            bisa dipakai ulang ke banyak menu.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="min-h-11 px-4 rounded-[10px] bg-terracotta text-surface text-sm font-semibold flex items-center gap-2 hover:bg-terracotta-hover transition-colors"
        >
          <Plus size={18} weight="bold" aria-hidden="true" />
          <span>Buat Grup Varian</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-6 space-y-3">
          <p className="text-sm font-medium text-text-secondary">
            Memuat template grup varian...
          </p>
          <div className="h-20 rounded-lg bg-subtle animate-pulse" />
        </div>
      ) : error ? (
        <div role="alert" className="bg-surface border border-danger rounded-xl p-6">
          <p className="text-sm font-semibold text-danger-text">{error}</p>
          <button
            type="button"
            onClick={loadGroups}
            className="mt-3 min-h-10 px-4 rounded-lg bg-subtle border border-border-strong text-sm font-semibold"
          >
            Muat Ulang
          </button>
        </div>
      ) : groups.length === 0 ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-8 text-center">
          <p className="text-base font-semibold text-text-primary">
            Belum ada grup varian
          </p>
          <p className="text-sm text-text-secondary mt-1 mb-4">
            Contoh grup varian: Suhu (Ice/Hot), Tingkat Gula, atau Tambahan
            Topping.
          </p>
          <button
            type="button"
            onClick={openNewModal}
            className="min-h-11 px-4 rounded-[10px] bg-terracotta text-surface text-sm font-semibold"
          >
            Buat Grup Varian Pertama
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <div
              key={group.id}
              className="bg-surface border border-border-subtle rounded-xl p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-border-subtle">
                <div>
                  <h2 className="font-display text-lg font-bold text-text-primary">
                    {group.name}
                  </h2>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {group.selection_type === "single"
                      ? "Pilih satu opsi"
                      : "Boleh pilih lebih dari satu"}{" "}
                    | {group.is_required ? "Wajib dipilih" : "Opsional"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openEditModal(group)}
                  className="min-h-10 px-3.5 rounded-lg bg-canvas border border-border-strong text-text-primary text-xs font-semibold hover:bg-subtle"
                >
                  Ubah Template
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {group.options.map((opt) => (
                  <span
                    key={opt.id}
                    className={`px-3 py-1.5 rounded-md border text-xs font-medium ${
                      opt.is_default
                        ? "bg-espresso text-surface border-espresso"
                        : "bg-canvas text-text-primary border-border-subtle"
                    }`}
                  >
                    {opt.name}
                    {opt.price_delta > 0
                      ? ` (+${formatRupiah(opt.price_delta)})`
                      : ""}
                    {opt.is_default ? " [Default]" : ""}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingGroup ? "Ubah Grup Varian" : "Buat Grup Varian"}
          className="fixed inset-0 z-50 bg-text-primary/45 p-4 flex items-center justify-center overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-surface border border-border-subtle rounded-xl p-6 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-dashed border-border-subtle">
              <h2 className="font-display text-lg font-bold text-text-primary">
                {editingGroup ? "Ubah Grup Varian" : "Buat Grup Varian"}
              </h2>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setModalOpen(false)}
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

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label
                  htmlFor="vg-name"
                  className="block text-sm font-semibold text-text-primary mb-1"
                >
                  Nama Grup Varian
                </label>
                <input
                  id="vg-name"
                  type="text"
                  required
                  placeholder="Contoh: Tingkat Gula"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="vg-type"
                    className="block text-sm font-semibold text-text-primary mb-1"
                  >
                    Tipe Pilihan
                  </label>
                  <select
                    id="vg-type"
                    value={selectionType}
                    onChange={(e) =>
                      setSelectionType(e.target.value as SelectionType)
                    }
                    className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-sm"
                  >
                    <option value="single">Pilih Satu (Radio)</option>
                    <option value="multiple">Pilih Banyak (Checkbox)</option>
                  </select>
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold text-text-primary">
                    <input
                      type="checkbox"
                      checked={isRequired}
                      onChange={(e) => setIsRequired(e.target.checked)}
                      className="w-4 h-4 accent-espresso"
                    />
                    <span>Wajib Dipilih</span>
                  </label>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-semibold text-text-primary">
                    Daftar Opsi Varian
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setOptions((prev) => [
                        ...prev,
                        {
                          name: "",
                          price_delta: 0,
                          is_default: false,
                          is_available: true,
                        },
                      ])
                    }
                    className="min-h-9 px-3 rounded-lg bg-subtle text-text-primary text-xs font-semibold"
                  >
                    + Tambah Opsi
                  </button>
                </div>

                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {options.map((opt, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg bg-canvas border border-border-subtle grid grid-cols-12 gap-2 items-center"
                    >
                      <div className="col-span-5">
                        <label className="sr-only" htmlFor={`opt-name-${idx}`}>
                          Nama opsi
                        </label>
                        <input
                          id={`opt-name-${idx}`}
                          type="text"
                          required
                          placeholder="Nama opsi"
                          value={opt.name}
                          onChange={(e) =>
                            setOptions((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, name: e.target.value } : row
                              )
                            )
                          }
                          className="w-full min-h-10 px-2.5 rounded-md bg-surface border border-border-strong text-sm"
                        />
                      </div>
                      <div className="col-span-4">
                        <label className="sr-only" htmlFor={`opt-price-${idx}`}>
                          Tambahan harga
                        </label>
                        <input
                          id={`opt-price-${idx}`}
                          type="number"
                          min={0}
                          step={500}
                          placeholder="0"
                          value={opt.price_delta}
                          onChange={(e) =>
                            setOptions((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      price_delta: Number(e.target.value || 0),
                                    }
                                  : row
                              )
                            )
                          }
                          className="w-full min-h-10 px-2.5 rounded-md bg-surface border border-border-strong text-sm tabular-nums"
                        />
                      </div>
                      <div className="col-span-2 flex justify-center">
                        <label className="inline-flex items-center gap-1 text-xs">
                          <input
                            type="checkbox"
                            checked={opt.is_default}
                            onChange={(e) =>
                              setOptions((prev) =>
                                prev.map((row, i) => {
                                  if (selectionType === "single") {
                                    return {
                                      ...row,
                                      is_default:
                                        i === idx ? e.target.checked : false,
                                    };
                                  }
                                  return i === idx
                                    ? { ...row, is_default: e.target.checked }
                                    : row;
                                })
                              )
                            }
                            className="w-4 h-4 accent-espresso"
                          />
                          <span>Def</span>
                        </label>
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          aria-label="Hapus opsi"
                          disabled={options.length <= 1}
                          onClick={() =>
                            setOptions((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="w-8 h-8 rounded flex items-center justify-center text-danger hover:bg-danger-tint disabled:opacity-35"
                        >
                          <Trash size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-border-subtle flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-11 px-4 rounded-[10px] bg-subtle border border-border-strong text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-11 px-5 rounded-[10px] bg-terracotta text-surface text-sm font-semibold hover:bg-terracotta-hover disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : "Simpan Template"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
