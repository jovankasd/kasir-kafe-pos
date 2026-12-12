"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, PushPin, Tag, X } from "@phosphor-icons/react";
import { formatRupiah } from "@/lib/format";
import type { AdminMenuPayload } from "@/lib/server-loaders";
import type { Category, MenuItem, ModifierGroup } from "@/lib/types";

interface AdminMenuClientProps {
  initialData?: AdminMenuPayload | null;
  initialError?: string | null;
}

export function AdminMenuClient({
  initialData = null,
  initialError = null,
}: AdminMenuClientProps = {}) {
  const [loading, setLoading] = useState(!initialData && !initialError);
  const [error, setError] = useState<string | null>(initialError);
  const [categories, setCategories] = useState<Category[]>(
    initialData?.categories ?? []
  );
  const [items, setItems] = useState<MenuItem[]>(initialData?.items ?? []);
  const [groups, setGroups] = useState<ModifierGroup[]>(
    initialData?.modifier_groups ?? []
  );
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all");

  // Menu form modal state
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [basePrice, setBasePrice] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [isAvailable, setIsAvailable] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [savingMenu, setSavingMenu] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [savingCat, setSavingCat] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/menu", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat daftar menu.");
        setLoading(false);
        return;
      }
      setCategories(data.categories ?? []);
      setItems(data.items ?? []);
      setGroups(data.modifier_groups ?? []);
    } catch {
      setError("Gagal terhubung ke server. Periksa koneksi internet.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialData || initialError) return;
    loadData();
  }, [initialData, initialError, loadData]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuModalOpen(false);
        setCatModalOpen(false);
      }
    }
    if (menuModalOpen || catModalOpen) {
      window.addEventListener("keydown", handleKey);
    }
    return () => window.removeEventListener("keydown", handleKey);
  }, [menuModalOpen, catModalOpen]);

  function openNewMenuModal() {
    setEditingItem(null);
    setName("");
    setCategoryId(categories[0]?.id ?? "");
    setBasePrice("");
    setIsPinned(false);
    setIsAvailable(true);
    setIsActive(true);
    setSelectedGroupIds([]);
    setFormError(null);
    setMenuModalOpen(true);
  }

  function openEditMenuModal(item: MenuItem) {
    setEditingItem(item);
    setName(item.name);
    setCategoryId(item.category_id);
    setBasePrice(String(item.base_price));
    setIsPinned(item.is_pinned);
    setIsAvailable(item.is_available);
    setIsActive(item.is_active);
    setSelectedGroupIds(item.modifier_groups.map((g) => g.id));
    setFormError(null);
    setMenuModalOpen(true);
  }

  async function handleSaveMenu(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const parsedPrice = Number.parseInt(basePrice, 10);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setFormError("Harga menu harus berupa angka Rupiah yang valid.");
      return;
    }

    setSavingMenu(true);
    try {
      const payload = {
        category_id: categoryId,
        name: name.trim(),
        base_price: parsedPrice,
        is_pinned: isPinned,
        is_available: isAvailable,
        is_active: isActive,
        modifier_group_ids: selectedGroupIds,
      };

      const url = editingItem
        ? `/api/admin/menu/${editingItem.id}`
        : "/api/admin/menu";
      const method = editingItem ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Gagal menyimpan menu.");
        setSavingMenu(false);
        return;
      }

      setMenuModalOpen(false);
      await loadData();
    } catch {
      setFormError("Gagal menghubungi server.");
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleQuickToggleAvailability(item: MenuItem) {
    const nextAvail = !item.is_available;
    setItems((prev) =>
      prev.map((m) =>
        m.id === item.id ? { ...m, is_available: nextAvail } : m
      )
    );
    const res = await fetch(`/api/admin/menu/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_available: nextAvail }),
    });
    if (!res.ok) {
      setItems((prev) =>
        prev.map((m) =>
          m.id === item.id ? { ...m, is_available: item.is_available } : m
        )
      );
    }
  }

  async function handleSaveCategory(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setSavingCat(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCatName.trim(),
          sort_order: categories.length + 1,
        }),
      });
      if (res.ok) {
        setNewCatName("");
        setCatModalOpen(false);
        await loadData();
      }
    } finally {
      setSavingCat(false);
    }
  }

  const filteredItems =
    activeCategoryId === "all"
      ? items
      : items.filter((item) => item.category_id === activeCategoryId);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-dashed border-border-subtle">
        <div>
          <h1 className="font-display text-2xl font-bold text-text-primary">
            Menu &amp; Kategori
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Atur daftar minuman dan camilan kafe. Foto menu tidak wajib.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setCatModalOpen(true)}
            className="min-h-11 px-4 rounded-[10px] bg-surface border border-border-strong text-text-primary text-sm font-semibold flex items-center gap-2 hover:bg-subtle transition-colors"
          >
            <Tag size={18} weight="regular" aria-hidden="true" />
            <span>Tambah Kategori</span>
          </button>
          <button
            type="button"
            disabled={categories.length === 0}
            onClick={openNewMenuModal}
            className="min-h-11 px-4 rounded-[10px] bg-terracotta text-surface text-sm font-semibold flex items-center gap-2 hover:bg-terracotta-hover disabled:opacity-45 transition-colors"
          >
            <Plus size={18} weight="bold" aria-hidden="true" />
            <span>Tambah Menu</span>
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-2 mb-5">
        <button
          type="button"
          onClick={() => setActiveCategoryId("all")}
          className={`min-h-10 px-3.5 rounded-lg text-sm font-semibold border transition-colors ${
            activeCategoryId === "all"
              ? "bg-espresso text-surface border-espresso"
              : "bg-surface text-text-primary border-border-subtle hover:bg-subtle"
          }`}
        >
          Semua ({items.length})
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCategoryId(cat.id)}
            className={`min-h-10 px-3.5 rounded-lg text-sm font-semibold border transition-colors ${
              activeCategoryId === cat.id
                ? "bg-espresso text-surface border-espresso"
                : "bg-surface text-text-primary border-border-subtle hover:bg-subtle"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* States: Loading / Error / Empty / Data */}
      {loading ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-6 space-y-3">
          <p className="text-sm font-medium text-text-secondary">
            Memuat daftar menu kafe...
          </p>
          <div className="h-14 rounded-lg bg-subtle animate-pulse" />
          <div className="h-14 rounded-lg bg-subtle animate-pulse" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="bg-surface border border-danger rounded-xl p-6"
        >
          <p className="text-sm font-semibold text-danger-text">{error}</p>
          <button
            type="button"
            onClick={loadData}
            className="mt-3 min-h-10 px-4 rounded-lg bg-subtle border border-border-strong text-sm font-semibold text-text-primary"
          >
            Muat Ulang
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-8 text-center">
          <p className="text-base font-semibold text-text-primary">
            Belum ada menu pada kategori ini
          </p>
          <p className="text-sm text-text-secondary mt-1 mb-4">
            {categories.length === 0
              ? "Buat kategori pertama terlebih dahulu (misalnya Coffee atau Non-Coffee)."
              : "Tambahkan menu baru agar langsung tampil di layar kasir."}
          </p>
          {categories.length === 0 ? (
            <button
              type="button"
              onClick={() => setCatModalOpen(true)}
              className="min-h-11 px-4 rounded-[10px] bg-terracotta text-surface text-sm font-semibold"
            >
              Buat Kategori Pertama
            </button>
          ) : (
            <button
              type="button"
              onClick={openNewMenuModal}
              className="min-h-11 px-4 rounded-[10px] bg-terracotta text-surface text-sm font-semibold"
            >
              Tambah Menu Baru
            </button>
          )}
        </div>
      ) : (
        <div className="bg-surface border border-border-subtle rounded-xl divide-y divide-border-subtle">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-base text-text-primary">
                    {item.name}
                  </span>
                  {item.is_pinned && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-subtle text-text-primary text-xs font-semibold">
                      <PushPin size={12} weight="bold" aria-hidden="true" />
                      Terlaris
                    </span>
                  )}
                  {!item.is_available && (
                    <span className="px-2 py-0.5 rounded-md bg-danger-tint text-danger-text text-xs font-bold">
                      HABIS
                    </span>
                  )}
                  {!item.is_active && (
                    <span className="px-2 py-0.5 rounded-md bg-subtle text-text-secondary text-xs font-semibold">
                      Arsip
                    </span>
                  )}
                </div>
                <p className="text-xs text-text-secondary mt-1">
                  {item.category_name} |{" "}
                  <span className="font-semibold text-text-primary tabular-nums">
                    {formatRupiah(item.base_price)}
                  </span>
                  {item.modifier_groups.length > 0
                    ? ` | Varian: ${item.modifier_groups
                        .map((g) => g.name)
                        .join(", ")}`
                    : " | Tanpa varian"}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleQuickToggleAvailability(item)}
                  className={`min-h-10 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                    item.is_available
                      ? "bg-success-tint text-success-text border-success"
                      : "bg-danger-tint text-danger-text border-danger"
                  }`}
                >
                  {item.is_available ? "Tersedia" : "Habis"}
                </button>
                <button
                  type="button"
                  onClick={() => openEditMenuModal(item)}
                  className="min-h-10 px-3.5 rounded-lg bg-canvas border border-border-strong text-text-primary text-xs font-semibold hover:bg-subtle transition-colors"
                >
                  Ubah
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Add / Edit Menu */}
      {menuModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? "Ubah Menu" : "Tambah Menu Baru"}
          className="fixed inset-0 z-50 bg-text-primary/45 p-4 flex items-center justify-center overflow-y-auto"
          onClick={() => setMenuModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-surface border border-border-subtle rounded-xl p-6 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-dashed border-border-subtle">
              <h2 className="font-display text-lg font-bold text-text-primary">
                {editingItem ? "Ubah Menu" : "Tambah Menu Baru"}
              </h2>
              <button
                type="button"
                aria-label="Tutup dialog menu"
                onClick={() => setMenuModalOpen(false)}
                className="w-10 h-10 rounded-lg bg-subtle text-text-primary flex items-center justify-center"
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

            <form onSubmit={handleSaveMenu} className="space-y-4">
              <div>
                <label
                  htmlFor="menu-name"
                  className="block text-sm font-semibold text-text-primary mb-1"
                >
                  Nama Menu
                </label>
                <input
                  id="menu-name"
                  type="text"
                  required
                  placeholder="Contoh: Es Kopi Susu Aren"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-text-primary placeholder:text-text-muted text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="menu-category"
                    className="block text-sm font-semibold text-text-primary mb-1"
                  >
                    Kategori
                  </label>
                  <select
                    id="menu-category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-text-primary text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="menu-price"
                    className="block text-sm font-semibold text-text-primary mb-1"
                  >
                    Harga Net (Rp)
                  </label>
                  <input
                    id="menu-price"
                    type="number"
                    min={0}
                    step={500}
                    required
                    placeholder="22000"
                    value={basePrice}
                    onChange={(e) => setBasePrice(e.target.value)}
                    className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-text-primary placeholder:text-text-muted text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <p className="text-sm font-semibold text-text-primary mb-2">
                  Grup Varian Terpasang (Opsional)
                </p>
                {groups.length === 0 ? (
                  <p className="text-xs text-text-secondary">
                    Belum ada grup varian. Buat template di menu Grup Varian.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {groups.map((g) => {
                      const checked = selectedGroupIds.includes(g.id);
                      return (
                        <label
                          key={g.id}
                          className={`min-h-11 px-3 rounded-lg border flex items-center gap-2 text-sm ${
                            checked
                              ? "bg-subtle border-espresso font-semibold text-text-primary"
                              : "bg-canvas border-border-subtle text-text-secondary"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedGroupIds((prev) => [...prev, g.id]);
                              } else {
                                setSelectedGroupIds((prev) =>
                                  prev.filter((x) => x !== g.id)
                                );
                              }
                            }}
                            className="w-4 h-4 accent-espresso"
                          />
                          <span className="truncate">{g.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-text-primary">
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => setIsPinned(e.target.checked)}
                    className="w-4 h-4 accent-espresso"
                  />
                  <span>Sematkan di Terlaris</span>
                </label>

                <label className="inline-flex items-center gap-2 text-sm font-medium text-text-primary">
                  <input
                    type="checkbox"
                    checked={isAvailable}
                    onChange={(e) => setIsAvailable(e.target.checked)}
                    className="w-4 h-4 accent-espresso"
                  />
                  <span>Stok Tersedia</span>
                </label>

                <label className="inline-flex items-center gap-2 text-sm font-medium text-text-primary">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 accent-espresso"
                  />
                  <span>Aktif di Katalog</span>
                </label>
              </div>

              <div className="pt-4 border-t border-border-subtle flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setMenuModalOpen(false)}
                  className="min-h-11 px-4 rounded-[10px] bg-subtle border border-border-strong text-text-primary text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingMenu}
                  className="min-h-11 px-5 rounded-[10px] bg-terracotta text-surface text-sm font-semibold hover:bg-terracotta-hover disabled:opacity-50"
                >
                  {savingMenu ? "Menyimpan..." : "Simpan Menu"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Add Category */}
      {catModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tambah Kategori Baru"
          className="fixed inset-0 z-50 bg-text-primary/45 p-4 flex items-center justify-center"
          onClick={() => setCatModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-surface border border-border-subtle rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-bold text-text-primary mb-4">
              Tambah Kategori
            </h2>
            <form onSubmit={handleSaveCategory} className="space-y-4">
              <div>
                <label
                  htmlFor="cat-name"
                  className="block text-sm font-semibold text-text-primary mb-1"
                >
                  Nama Kategori
                </label>
                <input
                  id="cat-name"
                  type="text"
                  required
                  placeholder="Contoh: Signature Coffee"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-lg bg-surface border border-border-strong text-text-primary text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="min-h-11 px-4 rounded-[10px] bg-subtle border border-border-strong text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="min-h-11 px-4 rounded-[10px] bg-terracotta text-surface text-sm font-semibold"
                >
                  {savingCat ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
