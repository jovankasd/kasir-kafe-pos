-- Migration 0001: Initial schema for Cafe POS PWA
-- Pure integer IDR arithmetic, WIB-ready timestamps, immutable snapshots, and audit guarantees.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles (linked 1:1 with auth.users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  auth_email text NOT NULL,
  full_name text NOT NULL CHECK (length(trim(full_name)) >= 2),
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'cashier')),
  pin_hash text,
  pin_failed_attempts integer NOT NULL DEFAULT 0 CHECK (pin_failed_attempts >= 0),
  pin_locked_until timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Paired POS Tablet Devices
CREATE TABLE public.pos_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_name text NOT NULL CHECK (length(trim(device_name)) >= 2),
  token_hash text NOT NULL UNIQUE,
  activated_by uuid NOT NULL REFERENCES public.profiles(id),
  is_active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Menu Categories
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) >= 1),
  color_token text NOT NULL DEFAULT 'espresso',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Menu Items (photo optional)
CREATE TABLE public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.categories(id),
  name text NOT NULL CHECK (length(trim(name)) >= 1),
  base_price integer NOT NULL CHECK (base_price >= 0),
  image_path text,
  is_available boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  is_pinned boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Reusable Modifier Groups
CREATE TABLE public.modifier_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) >= 1),
  selection_type text NOT NULL CHECK (selection_type IN ('single', 'multiple')),
  is_required boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Modifier Options
CREATE TABLE public.modifier_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.modifier_groups(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) >= 1),
  price_delta integer NOT NULL DEFAULT 0 CHECK (price_delta >= 0),
  is_default boolean NOT NULL DEFAULT false,
  is_available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);

-- 7. Menu <-> Modifier Group Junction
CREATE TABLE public.menu_item_modifier_groups (
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  modifier_group_id uuid NOT NULL REFERENCES public.modifier_groups(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (menu_item_id, modifier_group_id)
);

-- 8. Cashier Shifts (1 open shift at a time)
CREATE TABLE public.shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cashier_id uuid NOT NULL REFERENCES public.profiles(id),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opening_cash integer NOT NULL CHECK (opening_cash >= 0),
  total_cash_sales integer NOT NULL DEFAULT 0 CHECK (total_cash_sales >= 0),
  total_qris_sales integer NOT NULL DEFAULT 0 CHECK (total_qris_sales >= 0),
  total_expenses integer NOT NULL DEFAULT 0 CHECK (total_expenses >= 0),
  expected_cash integer,
  actual_cash integer,
  cash_variance integer,
  notes text,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

-- Guarantee only one open shift exists for the single-tablet cafe
CREATE UNIQUE INDEX idx_shifts_single_open ON public.shifts (status) WHERE status = 'open';
CREATE INDEX idx_shifts_opened_at ON public.shifts (opened_at DESC);

-- 9. Orders
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  shift_id uuid NOT NULL REFERENCES public.shifts(id),
  cashier_id uuid NOT NULL REFERENCES public.profiles(id),
  payment_method text NOT NULL CHECK (payment_method IN ('cash', 'qris')),
  total_amount integer NOT NULL CHECK (total_amount >= 0),
  cash_received integer,
  change_amount integer,
  qris_proof_path text,
  qris_proof_purged_at timestamptz,
  fulfillment_status text NOT NULL DEFAULT 'queued' CHECK (fulfillment_status IN ('queued', 'completed')),
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'voided')),
  void_reason text,
  voided_by uuid REFERENCES public.profiles(id),
  voided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,

  CONSTRAINT chk_orders_qris_proof CHECK (
    payment_method <> 'qris'
    OR status = 'voided'
    OR qris_proof_path IS NOT NULL
    OR qris_proof_purged_at IS NOT NULL
  ),
  CONSTRAINT chk_orders_cash_values CHECK (
    payment_method <> 'cash'
    OR (
      cash_received IS NOT NULL
      AND cash_received >= total_amount
      AND change_amount = cash_received - total_amount
    )
  ),
  CONSTRAINT chk_orders_void_audit CHECK (
    status <> 'voided'
    OR (
      void_reason IS NOT NULL
      AND length(trim(void_reason)) >= 5
      AND voided_by IS NOT NULL
      AND voided_at IS NOT NULL
    )
  )
);

CREATE INDEX idx_orders_created_wib ON public.orders (created_at DESC) WHERE status = 'paid';
CREATE INDEX idx_orders_brew_queue ON public.orders (fulfillment_status, created_at ASC)
  WHERE status = 'paid' AND fulfillment_status = 'queued';
CREATE INDEX idx_orders_qris_purge ON public.orders (created_at ASC) WHERE qris_proof_path IS NOT NULL;
CREATE INDEX idx_orders_shift_id ON public.orders (shift_id, created_at DESC);

-- 10. Order Items (Historical Snapshots)
CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL,
  item_name_snapshot text NOT NULL,
  category_name_snapshot text NOT NULL,
  unit_base_price integer NOT NULL CHECK (unit_base_price >= 0),
  modifiers_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  modifiers_total_delta integer NOT NULL DEFAULT 0 CHECK (modifiers_total_delta >= 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  line_total integer NOT NULL CHECK (line_total >= 0),
  notes text
);

CREATE INDEX idx_order_items_order_menu ON public.order_items (order_id, menu_item_id);

-- 11. Cash Drawer Expenses (Petty Cash)
CREATE TABLE public.cash_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id uuid NOT NULL REFERENCES public.shifts(id),
  recorded_by uuid NOT NULL REFERENCES public.profiles(id),
  amount integer NOT NULL CHECK (amount > 0),
  category text NOT NULL CHECK (length(trim(category)) >= 2),
  description text NOT NULL CHECK (length(trim(description)) >= 3),
  receipt_photo_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_cash_expenses_shift ON public.cash_expenses (shift_id, created_at DESC);

-- 12. Audit Logs
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_created ON public.audit_logs (created_at DESC);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_menu_items_updated_at
  BEFORE UPDATE ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
