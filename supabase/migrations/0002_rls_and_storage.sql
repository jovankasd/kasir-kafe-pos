-- Migration 0002: Row Level Security (Owner superset Admin) and Private Storage Buckets

-- Role helper functions
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.get_my_role() = 'owner', false);
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.get_my_role() IN ('admin', 'owner'), false);
$$;

-- Enable RLS on all 12 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_item_modifier_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE POLICY profiles_select_self_or_manager ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin_or_owner());

CREATE POLICY profiles_insert_owner ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (public.is_owner());

CREATE POLICY profiles_insert_admin_cashier_only ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (public.get_my_role() = 'admin' AND role = 'cashier');

CREATE POLICY profiles_update_owner ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

CREATE POLICY profiles_update_admin_cashier_only ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.get_my_role() = 'admin' AND role = 'cashier')
  WITH CHECK (public.get_my_role() = 'admin' AND role = 'cashier');

-- POS DEVICES (Owner only)
CREATE POLICY pos_devices_owner_all ON public.pos_devices
  FOR ALL TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- CATALOG TABLES (Authenticated read, Admin/Owner write)
CREATE POLICY categories_select_auth ON public.categories
  FOR SELECT TO authenticated USING (true);
CREATE POLICY categories_manage_admin ON public.categories
  FOR ALL TO authenticated
  USING (public.is_admin_or_owner())
  WITH CHECK (public.is_admin_or_owner());

CREATE POLICY menu_items_select_auth ON public.menu_items
  FOR SELECT TO authenticated USING (true);
CREATE POLICY menu_items_manage_admin ON public.menu_items
  FOR ALL TO authenticated
  USING (public.is_admin_or_owner())
  WITH CHECK (public.is_admin_or_owner());

CREATE POLICY modifier_groups_select_auth ON public.modifier_groups
  FOR SELECT TO authenticated USING (true);
CREATE POLICY modifier_groups_manage_admin ON public.modifier_groups
  FOR ALL TO authenticated
  USING (public.is_admin_or_owner())
  WITH CHECK (public.is_admin_or_owner());

CREATE POLICY modifier_options_select_auth ON public.modifier_options
  FOR SELECT TO authenticated USING (true);
CREATE POLICY modifier_options_manage_admin ON public.modifier_options
  FOR ALL TO authenticated
  USING (public.is_admin_or_owner())
  WITH CHECK (public.is_admin_or_owner());

CREATE POLICY menu_item_modifier_groups_select_auth ON public.menu_item_modifier_groups
  FOR SELECT TO authenticated USING (true);
CREATE POLICY menu_item_modifier_groups_manage_admin ON public.menu_item_modifier_groups
  FOR ALL TO authenticated
  USING (public.is_admin_or_owner())
  WITH CHECK (public.is_admin_or_owner());

-- SHIFTS (No DELETE; open shift allowed for active staff; close shift via RPC)
CREATE POLICY shifts_select_auth ON public.shifts
  FOR SELECT TO authenticated
  USING (public.get_my_role() IS NOT NULL);

CREATE POLICY shifts_insert_auth ON public.shifts
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_my_role() IS NOT NULL
    AND cashier_id = auth.uid()
    AND status = 'open'
  );

-- ORDERS & ORDER ITEMS (No DELETE; inserts/updates via atomic RPCs, fulfillment complete allowed for active staff)
CREATE POLICY orders_select_auth ON public.orders
  FOR SELECT TO authenticated
  USING (
    public.is_admin_or_owner()
    OR EXISTS (
      SELECT 1 FROM public.shifts s
      WHERE s.id = orders.shift_id AND s.status = 'open'
    )
  );

CREATE POLICY orders_update_fulfillment_auth ON public.orders
  FOR UPDATE TO authenticated
  USING (public.get_my_role() IS NOT NULL AND status = 'paid')
  WITH CHECK (public.get_my_role() IS NOT NULL AND status = 'paid');

CREATE POLICY order_items_select_auth ON public.order_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (
          public.is_admin_or_owner()
          OR EXISTS (
            SELECT 1 FROM public.shifts s
            WHERE s.id = o.shift_id AND s.status = 'open'
          )
        )
    )
  );

-- CASH EXPENSES (No DELETE; insert on open shift only)
CREATE POLICY cash_expenses_select_auth ON public.cash_expenses
  FOR SELECT TO authenticated
  USING (
    public.is_admin_or_owner()
    OR EXISTS (
      SELECT 1 FROM public.shifts s
      WHERE s.id = cash_expenses.shift_id AND s.status = 'open'
    )
  );

CREATE POLICY cash_expenses_insert_open_shift ON public.cash_expenses
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_my_role() IS NOT NULL
    AND recorded_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.shifts s
      WHERE s.id = cash_expenses.shift_id AND s.status = 'open'
    )
  );

-- AUDIT LOGS (Read Admin/Owner only, write via RPC/service)
CREATE POLICY audit_logs_select_manager ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin_or_owner());

-- STORAGE BUCKETS
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('qris-proofs', 'qris-proofs', false, 1048576, ARRAY['image/webp', 'image/jpeg', 'image/png']),
  ('expense-receipts', 'expense-receipts', false, 1048576, ARRAY['image/webp', 'image/jpeg', 'image/png']),
  ('menu-images', 'menu-images', true, 1048576, ARRAY['image/webp', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY storage_qris_insert_auth ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'qris-proofs'
    AND public.get_my_role() IS NOT NULL
  );

CREATE POLICY storage_qris_select_manager ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'qris-proofs'
    AND public.get_my_role() IS NOT NULL
  );

CREATE POLICY storage_qris_delete_owner ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'qris-proofs'
    AND public.is_owner()
  );

CREATE POLICY storage_expense_insert_auth ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'expense-receipts'
    AND public.get_my_role() IS NOT NULL
  );

CREATE POLICY storage_expense_select_manager ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'expense-receipts'
    AND public.get_my_role() IS NOT NULL
  );

CREATE POLICY storage_menu_select_public ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'menu-images');

CREATE POLICY storage_menu_manage_admin ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND public.is_admin_or_owner()
  )
  WITH CHECK (
    bucket_id = 'menu-images'
    AND public.is_admin_or_owner()
  );
