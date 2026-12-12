"use client";

import { useEffect, useState } from "react";
import { Minus, Plus, X } from "@phosphor-icons/react";
import { computeCartLineTotal } from "@/lib/calculations";
import { formatRupiah } from "@/lib/format";
import type { CartModifierSelection, MenuItem } from "@/lib/types";

interface ModifierSheetProps {
  menuItem: MenuItem;
  initialOptionIds?: string[];
  initialQuantity?: number;
  initialNotes?: string;
  submitLabel?: string;
  onClose: () => void;
  onConfirm: (payload: {
    modifiers: CartModifierSelection[];
    quantity: number;
    notes: string;
  }) => void;
}

export function ModifierSheet({
  menuItem,
  initialOptionIds,
  initialQuantity = 1,
  initialNotes = "",
  submitLabel = "Tambah ke Pesanan",
  onClose,
  onConfirm,
}: ModifierSheetProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    if (initialOptionIds) {
      return new Set(initialOptionIds);
    }
    const defaults = new Set<string>();
    for (const group of menuItem.modifier_groups) {
      const defOpts = group.options.filter((o) => o.is_default && o.is_available);
      if (defOpts.length > 0) {
        if (group.selection_type === "single") {
          defaults.add(defOpts[0].id);
        } else {
          defOpts.forEach((o) => defaults.add(o.id));
        }
      } else if (group.is_required && group.options.length > 0) {
        const firstAvail = group.options.find((o) => o.is_available);
        if (firstAvail) defaults.add(firstAvail.id);
      }
    }
    return defaults;
  });

  const [quantity, setQuantity] = useState(initialQuantity);
  const [notes, setNotes] = useState(initialNotes);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  function toggleOption(groupId: string, optionId: string, type: "single" | "multiple") {
    const group = menuItem.modifier_groups.find((g) => g.id === groupId);
    if (!group) return;

    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (type === "single") {
        for (const opt of group.options) {
          next.delete(opt.id);
        }
        next.add(optionId);
      } else {
        if (next.has(optionId)) {
          next.delete(optionId);
        } else {
          next.add(optionId);
        }
      }
      return next;
    });
  }

  const selectedModifiers: CartModifierSelection[] = [];
  for (const group of menuItem.modifier_groups) {
    for (const opt of group.options) {
      if (selectedIds.has(opt.id)) {
        selectedModifiers.push({
          option_id: opt.id,
          group_name: group.name,
          option_name: opt.name,
          price_delta: opt.price_delta,
        });
      }
    }
  }

  const missingRequired = menuItem.modifier_groups.some(
    (g) =>
      g.is_required && !g.options.some((opt) => selectedIds.has(opt.id))
  );

  const subtotal = computeCartLineTotal({
    unit_base_price: menuItem.base_price,
    modifiers: selectedModifiers,
    quantity,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pilih varian untuk ${menuItem.name}`}
      className="fixed inset-0 z-50 bg-text-primary/45 flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-[520px] max-h-[90dvh] bg-surface border border-border-subtle rounded-t-xl sm:rounded-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 pb-4 border-b border-dashed border-border-subtle flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-text-secondary">
              {menuItem.category_name}
            </p>
            <h2 className="font-display text-xl font-bold text-text-primary">
              {menuItem.name}
            </h2>
            <p className="text-sm font-semibold text-text-secondary tabular-nums mt-0.5">
              Harga dasar {formatRupiah(menuItem.base_price)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup pilihan varian"
            onClick={onClose}
            className="w-11 h-11 rounded-lg bg-subtle text-text-primary flex items-center justify-center shrink-0"
          >
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {/* Modifiers Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {menuItem.modifier_groups.map((group) => (
            <div key={group.id}>
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-display text-base font-semibold text-text-primary">
                  {group.name}
                </h3>
                <span className="text-xs font-medium text-text-secondary">
                  {group.is_required ? "Wajib pilih" : "Opsional"}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {group.options.map((opt) => {
                  const active = selectedIds.has(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!opt.is_available}
                      onClick={() =>
                        toggleOption(group.id, opt.id, group.selection_type)
                      }
                      className={`min-h-12 px-3 py-2 rounded-lg border text-left transition-colors ${
                        active
                          ? "bg-espresso text-surface border-espresso font-semibold"
                          : "bg-canvas text-text-primary border-border-strong hover:bg-subtle"
                      } disabled:opacity-45`}
                    >
                      <span className="block text-sm leading-tight">
                        {opt.name}
                      </span>
                      {opt.price_delta > 0 && (
                        <span
                          className={`block text-xs mt-0.5 tabular-nums ${
                            active ? "text-subtle" : "text-text-secondary"
                          }`}
                        >
                          +{formatRupiah(opt.price_delta)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div>
            <label
              htmlFor="item-note-input"
              className="block text-sm font-semibold text-text-primary mb-1.5"
            >
              Catatan Khusus (Opsional)
            </label>
            <input
              id="item-note-input"
              type="text"
              maxLength={120}
              placeholder="Contoh: Es dipisah atau sedikit es"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-11 px-3.5 rounded-lg bg-surface border border-border-strong text-sm text-text-primary placeholder:text-text-muted"
            />
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="p-4 sm:p-5 bg-surface border-t border-border-subtle flex items-center gap-3">
          <div className="flex items-center gap-1 bg-canvas border border-border-strong rounded-[10px] p-1">
            <button
              type="button"
              aria-label="Kurangi jumlah"
              disabled={quantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="w-11 h-11 rounded-lg bg-surface text-text-primary flex items-center justify-center disabled:opacity-40"
            >
              <Minus size={18} weight="bold" aria-hidden="true" />
            </button>
            <span className="w-9 text-center font-bold text-base tabular-nums">
              {quantity}
            </span>
            <button
              type="button"
              aria-label="Tambah jumlah"
              onClick={() => setQuantity((q) => Math.min(99, q + 1))}
              className="w-11 h-11 rounded-lg bg-surface text-text-primary flex items-center justify-center"
            >
              <Plus size={18} weight="bold" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            disabled={missingRequired}
            onClick={() =>
              onConfirm({
                modifiers: selectedModifiers,
                quantity,
                notes: notes.trim(),
              })
            }
            className="flex-1 min-h-[52px] px-4 rounded-[10px] bg-terracotta text-surface font-bold text-sm sm:text-base tabular-nums hover:bg-terracotta-hover disabled:opacity-45 transition-colors"
          >
            {submitLabel} - {formatRupiah(subtotal)}
          </button>
        </div>
      </div>
    </div>
  );
}
