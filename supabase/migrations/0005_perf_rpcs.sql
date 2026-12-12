-- Migration 0005: Single-shot POS bootstrap RPC to eliminate multi-wave query waterfalls

CREATE OR REPLACE FUNCTION public.get_pos_bootstrap()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
  v_profile jsonb;
  v_shift_id uuid;
  v_open_shift jsonb := NULL;
  v_categories jsonb := '[]'::jsonb;
  v_menu_items jsonb := '[]'::jsonb;
  v_shift_orders jsonb := '[]'::jsonb;
  v_queued_orders jsonb := '[]'::jsonb;
  v_shift_expenses jsonb := '[]'::jsonb;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesi tidak valid. Silakan login terlebih dahulu.';
  END IF;

  SELECT jsonb_build_object(
    'id', p.id,
    'auth_email', p.auth_email,
    'full_name', p.full_name,
    'role', p.role,
    'is_active', p.is_active,
    'pin_locked_until', p.pin_locked_until,
    'created_at', p.created_at
  )
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_uid AND p.is_active = true;

  IF v_profile IS NULL THEN
    RAISE EXCEPTION 'Akun tidak ditemukan atau sedang dinonaktifkan.';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(c)), '[]'::jsonb)
  INTO v_categories
  FROM (
    SELECT id, name, color_token, sort_order, is_active
    FROM public.categories
    WHERE is_active = true
    ORDER BY sort_order ASC, name ASC
  ) c;

  SELECT COALESCE(jsonb_agg(row_to_json(mi)), '[]'::jsonb)
  INTO v_menu_items
  FROM (
    SELECT
      m.id,
      m.category_id,
      cat.name AS category_name,
      m.name,
      m.base_price,
      m.image_path,
      m.is_available,
      m.is_active,
      m.is_pinned,
      m.sort_order,
      COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', g.id,
            'name', g.name,
            'selection_type', g.selection_type,
            'is_required', g.is_required,
            'sort_order', g.sort_order,
            'is_active', g.is_active,
            'options', COALESCE((
              SELECT jsonb_agg(
                jsonb_build_object(
                  'id', o.id,
                  'group_id', o.group_id,
                  'name', o.name,
                  'price_delta', o.price_delta,
                  'is_default', o.is_default,
                  'is_available', o.is_available,
                  'sort_order', o.sort_order
                )
                ORDER BY o.sort_order ASC, o.name ASC
              )
              FROM public.modifier_options o
              WHERE o.group_id = g.id AND o.is_available = true
            ), '[]'::jsonb)
          )
          ORDER BY link.sort_order ASC, g.sort_order ASC
        )
        FROM public.menu_item_modifier_groups link
        JOIN public.modifier_groups g ON g.id = link.modifier_group_id
        WHERE link.menu_item_id = m.id AND g.is_active = true
      ), '[]'::jsonb) AS modifier_groups
    FROM public.menu_items m
    JOIN public.categories cat ON cat.id = m.category_id
    WHERE m.is_active = true
    ORDER BY m.is_pinned DESC, m.sort_order ASC, m.name ASC
  ) mi;

  SELECT
    s.id,
    jsonb_build_object(
      'id', s.id,
      'cashier_id', s.cashier_id,
      'cashier_name', COALESCE(pr.full_name, v_profile->>'full_name'),
      'status', s.status,
      'opening_cash', s.opening_cash,
      'total_cash_sales', s.total_cash_sales,
      'total_qris_sales', s.total_qris_sales,
      'total_expenses', s.total_expenses,
      'expected_cash', s.expected_cash,
      'actual_cash', s.actual_cash,
      'cash_variance', s.cash_variance,
      'notes', s.notes,
      'opened_at', s.opened_at,
      'closed_at', s.closed_at
    )
  INTO v_shift_id, v_open_shift
  FROM public.shifts s
  LEFT JOIN public.profiles pr ON pr.id = s.cashier_id
  WHERE s.status = 'open'
  LIMIT 1;

  IF v_shift_id IS NOT NULL THEN
    WITH shift_ord AS (
      SELECT
        o.id,
        o.order_number,
        o.shift_id,
        o.cashier_id,
        o.payment_method,
        o.total_amount,
        o.cash_received,
        o.change_amount,
        o.qris_proof_path,
        o.qris_proof_purged_at,
        o.fulfillment_status,
        o.status,
        o.void_reason,
        o.voided_by,
        o.voided_at,
        o.created_at,
        o.completed_at,
        COALESCE((
          SELECT jsonb_agg(row_to_json(oi))
          FROM public.order_items oi
          WHERE oi.order_id = o.id
        ), '[]'::jsonb) AS items
      FROM public.orders o
      WHERE o.shift_id = v_shift_id
    )
    SELECT
      COALESCE((
        SELECT jsonb_agg(row_to_json(so) ORDER BY so.created_at DESC)
        FROM shift_ord so
      ), '[]'::jsonb),
      COALESCE((
        SELECT jsonb_agg(row_to_json(so) ORDER BY so.created_at ASC)
        FROM shift_ord so
        WHERE so.status = 'paid' AND so.fulfillment_status = 'queued'
      ), '[]'::jsonb)
    INTO v_shift_orders, v_queued_orders;

    SELECT COALESCE(jsonb_agg(row_to_json(ce) ORDER BY ce.created_at DESC), '[]'::jsonb)
    INTO v_shift_expenses
    FROM public.cash_expenses ce
    WHERE ce.shift_id = v_shift_id;
  END IF;

  RETURN jsonb_build_object(
    'profile', v_profile,
    'open_shift', v_open_shift,
    'categories', v_categories,
    'menu_items', v_menu_items,
    'queued_orders', v_queued_orders,
    'shift_orders', v_shift_orders,
    'shift_expenses', v_shift_expenses
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_pos_bootstrap() TO authenticated, service_role;
