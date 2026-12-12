-- Migration 0003: Atomic RPCs, PIN Verification, Quick Stock Toggle, and WIB Reports/Analytics

-- 1. Generate sequential WIB order number: ORD-YYMMDD-XXX
CREATE OR REPLACE FUNCTION public.generate_order_number_wib()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_wib_date date;
  v_prefix text;
  v_seq integer;
BEGIN
  v_wib_date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_prefix := 'ORD-' || to_char(v_wib_date, 'YYMMDD') || '-';

  PERFORM pg_advisory_xact_lock(hashtext('order_seq_' || v_prefix));

  SELECT COALESCE(MAX(CAST(split_part(order_number, '-', 3) AS integer)), 0) + 1
  INTO v_seq
  FROM public.orders
  WHERE order_number LIKE v_prefix || '%';

  RETURN v_prefix || lpad(v_seq::text, 3, '0');
END;
$$;

-- 2. Quick stock toggle (Cashier, Admin, Owner)
CREATE OR REPLACE FUNCTION public.toggle_menu_availability(
  p_menu_item_id uuid,
  p_is_available boolean
)
RETURNS public.menu_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_item public.menu_items;
BEGIN
  v_role := public.get_my_role();
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Akses ditolak: sesi pengguna tidak aktif';
  END IF;

  UPDATE public.menu_items
  SET is_available = p_is_available, updated_at = now()
  WHERE id = p_menu_item_id AND is_active = true
  RETURNING * INTO v_item;

  IF v_item.id IS NULL THEN
    RAISE EXCEPTION 'Menu tidak ditemukan atau sudah dinonaktifkan';
  END IF;

  RETURN v_item;
END;
$$;

-- 3. Create Order Atomic (recalculates prices & snapshots server-side)
CREATE OR REPLACE FUNCTION public.create_order_atomic(
  p_shift_id uuid,
  p_payment_method text,
  p_cash_received integer,
  p_qris_proof_path text,
  p_items jsonb
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_role text;
  v_shift public.shifts;
  v_order public.orders;
  v_order_number text;
  v_item jsonb;
  v_menu record;
  v_opt_id uuid;
  v_opt record;
  v_mods_json jsonb;
  v_mods_delta integer;
  v_qty integer;
  v_line_total integer;
  v_total_amount integer := 0;
  v_change_amount integer := NULL;
  v_cash_received integer := NULL;
  v_proof_path text := NULL;
  v_order_id uuid := gen_random_uuid();
  v_prepared_items jsonb := '[]'::jsonb;
BEGIN
  v_actor_id := auth.uid();
  v_role := public.get_my_role();
  IF v_actor_id IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Sesi tidak valid. Silakan login ulang.';
  END IF;

  IF p_payment_method NOT IN ('cash', 'qris') THEN
    RAISE EXCEPTION 'Metode pembayaran tidak valid.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Keranjang pesanan tidak boleh kosong.';
  END IF;

  SELECT * INTO v_shift FROM public.shifts WHERE id = p_shift_id FOR UPDATE;
  IF v_shift.id IS NULL OR v_shift.status <> 'open' THEN
    RAISE EXCEPTION 'Shift belum dibuka atau sudah ditutup. Buka shift terlebih dahulu.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::integer, 0);
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Jumlah item pesanan harus lebih dari 0.';
    END IF;

    SELECT m.id, m.name, m.base_price, m.is_available, m.is_active, c.name AS category_name
    INTO v_menu
    FROM public.menu_items m
    JOIN public.categories c ON c.id = m.category_id
    WHERE m.id = (v_item->>'menu_item_id')::uuid;

    IF v_menu.id IS NULL OR NOT v_menu.is_active THEN
      RAISE EXCEPTION 'Salah satu menu sudah tidak aktif di katalog.';
    END IF;

    IF NOT v_menu.is_available THEN
      RAISE EXCEPTION 'Menu "%" sedang berstatus Habis.', v_menu.name;
    END IF;

    v_mods_json := '[]'::jsonb;
    v_mods_delta := 0;

    IF v_item ? 'modifier_option_ids' AND jsonb_typeof(v_item->'modifier_option_ids') = 'array' THEN
      FOR v_opt_id IN
        SELECT (value #>> '{}')::uuid
        FROM jsonb_array_elements(v_item->'modifier_option_ids')
      LOOP
        SELECT o.id, o.name AS option_name, o.price_delta, g.name AS group_name
        INTO v_opt
        FROM public.modifier_options o
        JOIN public.modifier_groups g ON g.id = o.group_id
        JOIN public.menu_item_modifier_groups link ON link.modifier_group_id = g.id
        WHERE o.id = v_opt_id
          AND link.menu_item_id = v_menu.id
          AND o.is_available = true
          AND g.is_active = true;

        IF v_opt.id IS NULL THEN
          RAISE EXCEPTION 'Pilihan varian tidak valid atau tidak tersedia untuk menu "%".', v_menu.name;
        END IF;

        v_mods_delta := v_mods_delta + v_opt.price_delta;
        v_mods_json := v_mods_json || jsonb_build_object(
          'option_id', v_opt.id,
          'group_name', v_opt.group_name,
          'option_name', v_opt.option_name,
          'price_delta', v_opt.price_delta
        );
      END LOOP;
    END IF;

    v_line_total := (v_menu.base_price + v_mods_delta) * v_qty;
    v_total_amount := v_total_amount + v_line_total;

    v_prepared_items := v_prepared_items || jsonb_build_object(
      'menu_item_id', v_menu.id,
      'item_name_snapshot', v_menu.name,
      'category_name_snapshot', v_menu.category_name,
      'unit_base_price', v_menu.base_price,
      'modifiers_snapshot', v_mods_json,
      'modifiers_total_delta', v_mods_delta,
      'quantity', v_qty,
      'line_total', v_line_total,
      'notes', NULLIF(trim(COALESCE(v_item->>'notes', '')), '')
    );
  END LOOP;

  IF p_payment_method = 'cash' THEN
    IF p_cash_received IS NULL OR p_cash_received < v_total_amount THEN
      RAISE EXCEPTION 'Nominal tunai diterima kurang dari total belanja.';
    END IF;
    v_cash_received := p_cash_received;
    v_change_amount := p_cash_received - v_total_amount;
  ELSE
    IF p_qris_proof_path IS NULL OR length(trim(p_qris_proof_path)) = 0 THEN
      RAISE EXCEPTION 'Foto bukti transfer QRIS wajib diunggah sebelum menyelesaikan transaksi.';
    END IF;
    v_proof_path := trim(p_qris_proof_path);
  END IF;

  v_order_number := public.generate_order_number_wib();

  INSERT INTO public.orders (
    id, order_number, shift_id, cashier_id, payment_method,
    total_amount, cash_received, change_amount, qris_proof_path,
    fulfillment_status, status
  )
  VALUES (
    v_order_id, v_order_number, p_shift_id, v_actor_id, p_payment_method,
    v_total_amount, v_cash_received, v_change_amount, v_proof_path,
    'queued', 'paid'
  )
  RETURNING * INTO v_order;

  INSERT INTO public.order_items (
    order_id, menu_item_id, item_name_snapshot, category_name_snapshot,
    unit_base_price, modifiers_snapshot, modifiers_total_delta, quantity, line_total, notes
  )
  SELECT
    v_order_id,
    (elem->>'menu_item_id')::uuid,
    elem->>'item_name_snapshot',
    elem->>'category_name_snapshot',
    (elem->>'unit_base_price')::integer,
    elem->'modifiers_snapshot',
    (elem->>'modifiers_total_delta')::integer,
    (elem->>'quantity')::integer,
    (elem->>'line_total')::integer,
    elem->>'notes'
  FROM jsonb_array_elements(v_prepared_items) AS elem;

  RETURN v_order;
END;
$$;

-- 4. Void Order Atomic (Mandatory reason >= 5 chars, writes audit_logs)
CREATE OR REPLACE FUNCTION public.void_order_atomic(
  p_order_id uuid,
  p_reason text
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_role text;
  v_clean_reason text;
  v_order public.orders;
  v_shift_status text;
BEGIN
  v_actor_id := auth.uid();
  v_role := public.get_my_role();
  IF v_actor_id IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Sesi pengguna tidak valid.';
  END IF;

  v_clean_reason := trim(COALESCE(p_reason, ''));
  IF length(v_clean_reason) < 5 THEN
    RAISE EXCEPTION 'Alasan pembatalan (Void) wajib diisi minimal 5 karakter.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan.';
  END IF;

  IF v_order.status = 'voided' THEN
    RAISE EXCEPTION 'Transaksi ini sudah pernah dibatalkan.';
  END IF;

  SELECT status INTO v_shift_status FROM public.shifts WHERE id = v_order.shift_id;
  IF v_role = 'cashier' AND v_shift_status <> 'open' THEN
    RAISE EXCEPTION 'Kasir hanya dapat membatalkan transaksi pada shift yang masih aktif.';
  END IF;

  UPDATE public.orders
  SET
    status = 'voided',
    fulfillment_status = 'completed',
    completed_at = COALESCE(completed_at, now()),
    void_reason = v_clean_reason,
    voided_by = v_actor_id,
    voided_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_actor_id,
    'ORDER_VOIDED',
    'orders',
    v_order.id,
    jsonb_build_object(
      'order_number', v_order.order_number,
      'payment_method', v_order.payment_method,
      'total_amount', v_order.total_amount,
      'void_reason', v_clean_reason
    )
  );

  RETURN v_order;
END;
$$;

-- 5. Close Shift Atomic (Reconciles Cash, QRIS, Expenses & Variance)
CREATE OR REPLACE FUNCTION public.close_shift_atomic(
  p_shift_id uuid,
  p_actual_cash integer,
  p_notes text DEFAULT NULL
)
RETURNS public.shifts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_role text;
  v_shift public.shifts;
  v_cash_sales integer;
  v_qris_sales integer;
  v_expenses integer;
  v_expected integer;
  v_variance integer;
  v_clean_notes text;
BEGIN
  v_actor_id := auth.uid();
  v_role := public.get_my_role();
  IF v_actor_id IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Sesi pengguna tidak valid.';
  END IF;

  IF p_actual_cash IS NULL OR p_actual_cash < 0 THEN
    RAISE EXCEPTION 'Nominal kas fisik tidak boleh negatif.';
  END IF;

  SELECT * INTO v_shift FROM public.shifts WHERE id = p_shift_id FOR UPDATE;
  IF v_shift.id IS NULL THEN
    RAISE EXCEPTION 'Data shift tidak ditemukan.';
  END IF;
  IF v_shift.status = 'closed' THEN
    RAISE EXCEPTION 'Shift ini sudah ditutup sebelumnya.';
  END IF;

  SELECT
    COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total_amount ELSE 0 END), 0)::integer,
    COALESCE(SUM(CASE WHEN payment_method = 'qris' THEN total_amount ELSE 0 END), 0)::integer
  INTO v_cash_sales, v_qris_sales
  FROM public.orders
  WHERE shift_id = p_shift_id AND status = 'paid';

  SELECT COALESCE(SUM(amount), 0)::integer
  INTO v_expenses
  FROM public.cash_expenses
  WHERE shift_id = p_shift_id;

  v_expected := v_shift.opening_cash + v_cash_sales - v_expenses;
  v_variance := p_actual_cash - v_expected;
  v_clean_notes := NULLIF(trim(COALESCE(p_notes, '')), '');

  IF v_variance <> 0 AND (v_clean_notes IS NULL OR length(v_clean_notes) < 3) THEN
    RAISE EXCEPTION 'Terdapat selisih kas sebesar Rp %. Wajib isi catatan penjelasan sebelum menutup shift.', v_variance;
  END IF;

  UPDATE public.shifts
  SET
    status = 'closed',
    total_cash_sales = v_cash_sales,
    total_qris_sales = v_qris_sales,
    total_expenses = v_expenses,
    expected_cash = v_expected,
    actual_cash = p_actual_cash,
    cash_variance = v_variance,
    notes = v_clean_notes,
    closed_at = now()
  WHERE id = p_shift_id
  RETURNING * INTO v_shift;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_actor_id,
    'SHIFT_CLOSED',
    'shifts',
    v_shift.id,
    jsonb_build_object(
      'opening_cash', v_shift.opening_cash,
      'cash_sales', v_cash_sales,
      'qris_sales', v_qris_sales,
      'expenses', v_expenses,
      'expected_cash', v_expected,
      'actual_cash', p_actual_cash,
      'cash_variance', v_variance
    )
  );

  RETURN v_shift;
END;
$$;

-- 6. Paired Device Cashiers Lookup & Rate-Limited PIN Verification
CREATE OR REPLACE FUNCTION public.get_device_cashiers(
  p_token_hash text
)
RETURNS TABLE (
  id uuid,
  full_name text,
  pin_locked_until timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_device_id uuid;
BEGIN
  SELECT d.id INTO v_device_id
  FROM public.pos_devices d
  WHERE d.token_hash = p_token_hash AND d.is_active = true;

  IF v_device_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.pos_devices SET last_seen_at = now() WHERE id = v_device_id;

  RETURN QUERY
  SELECT p.id, p.full_name, p.pin_locked_until
  FROM public.profiles p
  WHERE p.role = 'cashier' AND p.is_active = true
  ORDER BY p.full_name ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_cashier_pin_attempt(
  p_token_hash text,
  p_cashier_id uuid,
  p_pin text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_device_id uuid;
  v_profile public.profiles;
  v_attempts integer;
  v_lock_until timestamptz;
BEGIN
  SELECT id INTO v_device_id
  FROM public.pos_devices
  WHERE token_hash = p_token_hash AND is_active = true;

  IF v_device_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'DEVICE_UNPAIRED', 'message', 'Perangkat tablet belum diaktivasi oleh Owner.');
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = p_cashier_id AND role = 'cashier' AND is_active = true
  FOR UPDATE;

  IF v_profile.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CASHIER_NOT_FOUND', 'message', 'Akun kasir tidak ditemukan atau dinonaktifkan.');
  END IF;

  IF v_profile.pin_locked_until IS NOT NULL AND v_profile.pin_locked_until > now() THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'PIN_LOCKED',
      'locked_until', v_profile.pin_locked_until,
      'message', 'Terlalu banyak percobaan PIN salah. Tunggu hingga kunci selesai.'
    );
  END IF;

  IF v_profile.pin_hash IS NULL OR crypt(p_pin, v_profile.pin_hash) <> v_profile.pin_hash THEN
    v_attempts := CASE
      WHEN v_profile.pin_locked_until IS NOT NULL AND v_profile.pin_locked_until <= now() THEN 1
      ELSE v_profile.pin_failed_attempts + 1
    END;

    IF v_attempts >= 5 THEN
      v_lock_until := now() + interval '5 minutes';
      UPDATE public.profiles
      SET pin_failed_attempts = v_attempts, pin_locked_until = v_lock_until
      WHERE id = v_profile.id;

      RETURN jsonb_build_object(
        'ok', false,
        'code', 'PIN_LOCKED',
        'locked_until', v_lock_until,
        'remaining_attempts', 0,
        'message', 'PIN salah 5 kali. Akun dikunci selama 5 menit.'
      );
    ELSE
      UPDATE public.profiles
      SET pin_failed_attempts = v_attempts, pin_locked_until = NULL
      WHERE id = v_profile.id;

      RETURN jsonb_build_object(
        'ok', false,
        'code', 'INVALID_PIN',
        'remaining_attempts', 5 - v_attempts,
        'message', format('PIN salah. Sisa percobaan: %s kali.', 5 - v_attempts)
      );
    END IF;
  END IF;

  UPDATE public.profiles
  SET pin_failed_attempts = 0, pin_locked_until = NULL
  WHERE id = v_profile.id;

  UPDATE public.pos_devices SET last_seen_at = now() WHERE id = v_device_id;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_profile.id,
    'auth_email', v_profile.auth_email,
    'full_name', v_profile.full_name
  );
END;
$$;

-- 7. WIB Period Bounds Helper
CREATE OR REPLACE FUNCTION public.get_wib_period_bounds(
  p_period text,
  p_ref_date date
)
RETURNS TABLE (
  start_ts timestamptz,
  end_ts timestamptz,
  prev_start_ts timestamptz,
  prev_end_ts timestamptz
)
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_start_local timestamp;
  v_end_local timestamp;
  v_prev_start_local timestamp;
BEGIN
  IF p_period = 'day' THEN
    v_start_local := p_ref_date::timestamp;
    v_end_local := v_start_local + interval '1 day';
    v_prev_start_local := v_start_local - interval '1 day';
  ELSIF p_period = 'week' THEN
    -- date_trunc('week', date) starts Monday in PostgreSQL
    v_start_local := date_trunc('week', p_ref_date::timestamp);
    v_end_local := v_start_local + interval '7 days';
    v_prev_start_local := v_start_local - interval '7 days';
  ELSIF p_period = 'month' THEN
    v_start_local := date_trunc('month', p_ref_date::timestamp);
    v_end_local := v_start_local + interval '1 month';
    v_prev_start_local := v_start_local - interval '1 month';
  ELSIF p_period = 'year' THEN
    v_start_local := date_trunc('year', p_ref_date::timestamp);
    v_end_local := v_start_local + interval '1 year';
    v_prev_start_local := v_start_local - interval '1 year';
  ELSE
    RAISE EXCEPTION 'Periode tidak valid: %. Gunakan day, week, month, atau year.', p_period;
  END IF;

  start_ts := v_start_local AT TIME ZONE 'Asia/Jakarta';
  end_ts := v_end_local AT TIME ZONE 'Asia/Jakarta';
  prev_start_ts := v_prev_start_local AT TIME ZONE 'Asia/Jakarta';
  prev_end_ts := start_ts;
  RETURN NEXT;
END;
$$;

-- 8. Owner Summary Report (WIB)
CREATE OR REPLACE FUNCTION public.get_owner_summary(
  p_period text,
  p_ref_date date DEFAULT ((now() AT TIME ZONE 'Asia/Jakarta')::date)
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bounds record;
  v_gross integer;
  v_cash_sales integer;
  v_qris_sales integer;
  v_cash_count integer;
  v_qris_count integer;
  v_paid_count integer;
  v_void_count integer;
  v_void_amount integer;
  v_expenses integer;
  v_cups_sold integer;
  v_variance_shifts integer;
  v_prev_gross integer;
  v_prev_orders integer;
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'Akses ditolak: khusus Owner.';
  END IF;

  SELECT * INTO v_bounds FROM public.get_wib_period_bounds(p_period, p_ref_date);

  SELECT
    COALESCE(SUM(CASE WHEN status = 'paid' THEN total_amount ELSE 0 END), 0)::integer,
    COALESCE(SUM(CASE WHEN status = 'paid' AND payment_method = 'cash' THEN total_amount ELSE 0 END), 0)::integer,
    COALESCE(SUM(CASE WHEN status = 'paid' AND payment_method = 'qris' THEN total_amount ELSE 0 END), 0)::integer,
    COALESCE(COUNT(*) FILTER (WHERE status = 'paid' AND payment_method = 'cash'), 0)::integer,
    COALESCE(COUNT(*) FILTER (WHERE status = 'paid' AND payment_method = 'qris'), 0)::integer,
    COALESCE(COUNT(*) FILTER (WHERE status = 'paid'), 0)::integer,
    COALESCE(COUNT(*) FILTER (WHERE status = 'voided'), 0)::integer,
    COALESCE(SUM(CASE WHEN status = 'voided' THEN total_amount ELSE 0 END), 0)::integer
  INTO v_gross, v_cash_sales, v_qris_sales, v_cash_count, v_qris_count, v_paid_count, v_void_count, v_void_amount
  FROM public.orders
  WHERE created_at >= v_bounds.start_ts AND created_at < v_bounds.end_ts;

  SELECT COALESCE(SUM(oi.quantity), 0)::integer
  INTO v_cups_sold
  FROM public.order_items oi
  JOIN public.orders o ON o.id = oi.order_id
  WHERE o.status = 'paid' AND o.created_at >= v_bounds.start_ts AND o.created_at < v_bounds.end_ts;

  SELECT COALESCE(SUM(amount), 0)::integer
  INTO v_expenses
  FROM public.cash_expenses
  WHERE created_at >= v_bounds.start_ts AND created_at < v_bounds.end_ts;

  SELECT COALESCE(COUNT(*), 0)::integer
  INTO v_variance_shifts
  FROM public.shifts
  WHERE status = 'closed'
    AND cash_variance IS NOT NULL
    AND cash_variance <> 0
    AND closed_at >= v_bounds.start_ts AND closed_at < v_bounds.end_ts;

  SELECT
    COALESCE(SUM(total_amount), 0)::integer,
    COALESCE(COUNT(*), 0)::integer
  INTO v_prev_gross, v_prev_orders
  FROM public.orders
  WHERE status = 'paid'
    AND created_at >= v_bounds.prev_start_ts
    AND created_at < v_bounds.prev_end_ts;

  RETURN jsonb_build_object(
    'period', p_period,
    'start_at', v_bounds.start_ts,
    'end_at', v_bounds.end_ts,
    'gross_revenue', v_gross,
    'cash_sales', v_cash_sales,
    'qris_sales', v_qris_sales,
    'cash_count', v_cash_count,
    'qris_count', v_qris_count,
    'paid_orders_count', v_paid_count,
    'total_expenses', v_expenses,
    'net_operating_cashflow', v_gross - v_expenses,
    'cups_sold', v_cups_sold,
    'aov', CASE WHEN v_paid_count > 0 THEN ROUND(v_gross::numeric / v_paid_count)::integer ELSE 0 END,
    'void_count', v_void_count,
    'void_amount', v_void_amount,
    'variance_shifts_count', v_variance_shifts,
    'has_previous_data', v_prev_orders > 0,
    'previous_gross_revenue', CASE WHEN v_prev_orders > 0 THEN v_prev_gross ELSE NULL END
  );
END;
$$;

-- 9. Owner Sales Analytics RPC (WIB: Top/Slow-Moving, Variants, Peak Hours/Days, Category Share)
CREATE OR REPLACE FUNCTION public.get_owner_analytics(
  p_period text,
  p_ref_date date DEFAULT ((now() AT TIME ZONE 'Asia/Jakarta')::date)
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bounds record;
  v_paid_orders integer;
  v_total_cups integer;
  v_total_revenue integer;
  v_prev_orders integer;
  v_prev_cups integer;
  v_prev_revenue integer;
  v_top_items jsonb;
  v_slow_items jsonb;
  v_variants jsonb;
  v_peak_hours jsonb;
  v_busiest_days jsonb;
  v_categories jsonb;
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'Akses ditolak: khusus Owner.';
  END IF;

  SELECT * INTO v_bounds FROM public.get_wib_period_bounds(p_period, p_ref_date);

  SELECT
    COALESCE(COUNT(*), 0)::integer,
    COALESCE(SUM(total_amount), 0)::integer
  INTO v_paid_orders, v_total_revenue
  FROM public.orders
  WHERE status = 'paid'
    AND created_at >= v_bounds.start_ts
    AND created_at < v_bounds.end_ts;

  SELECT COALESCE(SUM(oi.quantity), 0)::integer
  INTO v_total_cups
  FROM public.order_items oi
  JOIN public.orders o ON o.id = oi.order_id
  WHERE o.status = 'paid'
    AND o.created_at >= v_bounds.start_ts
    AND o.created_at < v_bounds.end_ts;

  SELECT
    COALESCE(COUNT(*), 0)::integer,
    COALESCE(SUM(total_amount), 0)::integer
  INTO v_prev_orders, v_prev_revenue
  FROM public.orders
  WHERE status = 'paid'
    AND created_at >= v_bounds.prev_start_ts
    AND created_at < v_bounds.prev_end_ts;

  SELECT COALESCE(SUM(oi.quantity), 0)::integer
  INTO v_prev_cups
  FROM public.order_items oi
  JOIN public.orders o ON o.id = oi.order_id
  WHERE o.status = 'paid'
    AND o.created_at >= v_bounds.prev_start_ts
    AND o.created_at < v_bounds.prev_end_ts;

  -- Top items
  WITH current_sales AS (
    SELECT
      oi.menu_item_id,
      MAX(oi.item_name_snapshot) AS item_name,
      MAX(oi.category_name_snapshot) AS category_name,
      SUM(oi.quantity)::integer AS qty_sold,
      SUM(oi.line_total)::integer AS revenue
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.status = 'paid'
      AND o.created_at >= v_bounds.start_ts
      AND o.created_at < v_bounds.end_ts
    GROUP BY oi.menu_item_id, oi.item_name_snapshot
  ),
  prev_sales AS (
    SELECT
      oi.menu_item_id,
      SUM(oi.quantity)::integer AS prev_qty_sold
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.status = 'paid'
      AND o.created_at >= v_bounds.prev_start_ts
      AND o.created_at < v_bounds.prev_end_ts
    GROUP BY oi.menu_item_id
  )
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_top_items
  FROM (
    SELECT
      c.menu_item_id,
      c.item_name,
      c.category_name,
      c.qty_sold,
      c.revenue,
      CASE WHEN v_total_revenue > 0
        THEN ROUND((c.revenue::numeric / v_total_revenue) * 100, 1)
        ELSE 0
      END AS revenue_share_pct,
      CASE WHEN v_prev_orders > 0 THEN COALESCE(p.prev_qty_sold, 0) ELSE NULL END AS prev_qty_sold
    FROM current_sales c
    LEFT JOIN prev_sales p ON p.menu_item_id = c.menu_item_id
    ORDER BY c.qty_sold DESC, c.revenue DESC
    LIMIT 15
  ) t;

  -- Slow-moving items (includes active menu items with 0 sales)
  WITH item_counts AS (
    SELECT
      oi.menu_item_id,
      SUM(oi.quantity)::integer AS qty_sold,
      SUM(oi.line_total)::integer AS revenue
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.status = 'paid'
      AND o.created_at >= v_bounds.start_ts
      AND o.created_at < v_bounds.end_ts
    GROUP BY oi.menu_item_id
  )
  SELECT COALESCE(jsonb_agg(row_to_json(s)), '[]'::jsonb)
  INTO v_slow_items
  FROM (
    SELECT
      m.id AS menu_item_id,
      m.name AS item_name,
      cat.name AS category_name,
      COALESCE(ic.qty_sold, 0)::integer AS qty_sold,
      COALESCE(ic.revenue, 0)::integer AS revenue
    FROM public.menu_items m
    JOIN public.categories cat ON cat.id = m.category_id
    LEFT JOIN item_counts ic ON ic.menu_item_id = m.id
    WHERE m.is_active = true
    ORDER BY COALESCE(ic.qty_sold, 0) ASC, m.name ASC
    LIMIT 15
  ) s;

  -- Variant Preferences
  WITH expanded AS (
    SELECT
      mod->>'group_name' AS group_name,
      mod->>'option_name' AS option_name,
      oi.quantity
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    CROSS JOIN LATERAL jsonb_array_elements(oi.modifiers_snapshot) AS mod
    WHERE o.status = 'paid'
      AND o.created_at >= v_bounds.start_ts
      AND o.created_at < v_bounds.end_ts
  ),
  grouped AS (
    SELECT
      group_name,
      option_name,
      SUM(quantity)::integer AS qty_selected
    FROM expanded
    GROUP BY group_name, option_name
  ),
  group_totals AS (
    SELECT group_name, SUM(qty_selected)::integer AS group_total
    FROM grouped
    GROUP BY group_name
  )
  SELECT COALESCE(jsonb_agg(row_to_json(vg)), '[]'::jsonb)
  INTO v_variants
  FROM (
    SELECT
      gt.group_name,
      gt.group_total,
      (
        SELECT jsonb_agg(jsonb_build_object(
          'option_name', g.option_name,
          'qty_selected', g.qty_selected,
          'pct', CASE WHEN gt.group_total > 0 THEN ROUND((g.qty_selected::numeric / gt.group_total) * 100, 1) ELSE 0 END
        ) ORDER BY g.qty_selected DESC, g.option_name ASC)
        FROM grouped g
        WHERE g.group_name = gt.group_name
      ) AS options
    FROM group_totals gt
    ORDER BY gt.group_total DESC, gt.group_name ASC
  ) vg;

  -- Peak Hours (WIB)
  SELECT COALESCE(jsonb_agg(row_to_json(ph)), '[]'::jsonb)
  INTO v_peak_hours
  FROM (
    SELECT
      EXTRACT(HOUR FROM created_at AT TIME ZONE 'Asia/Jakarta')::integer AS hour_wib,
      COUNT(*)::integer AS orders_count,
      COALESCE(SUM(total_amount), 0)::integer AS revenue
    FROM public.orders
    WHERE status = 'paid'
      AND created_at >= v_bounds.start_ts
      AND created_at < v_bounds.end_ts
    GROUP BY 1
    ORDER BY 1 ASC
  ) ph;

  -- Busiest Days (ISO Day of Week WIB: 1=Senin .. 7=Minggu)
  SELECT COALESCE(jsonb_agg(row_to_json(bd)), '[]'::jsonb)
  INTO v_busiest_days
  FROM (
    SELECT
      EXTRACT(ISODOW FROM created_at AT TIME ZONE 'Asia/Jakarta')::integer AS iso_dow,
      COUNT(*)::integer AS orders_count,
      COALESCE(SUM(total_amount), 0)::integer AS revenue
    FROM public.orders
    WHERE status = 'paid'
      AND created_at >= v_bounds.start_ts
      AND created_at < v_bounds.end_ts
    GROUP BY 1
    ORDER BY 1 ASC
  ) bd;

  -- Category Breakdown
  SELECT COALESCE(jsonb_agg(row_to_json(cb)), '[]'::jsonb)
  INTO v_categories
  FROM (
    SELECT
      oi.category_name_snapshot AS category_name,
      SUM(oi.quantity)::integer AS cups_sold,
      SUM(oi.line_total)::integer AS revenue,
      CASE WHEN v_total_revenue > 0
        THEN ROUND((SUM(oi.line_total)::numeric / v_total_revenue) * 100, 1)
        ELSE 0
      END AS share_pct
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.status = 'paid'
      AND o.created_at >= v_bounds.start_ts
      AND o.created_at < v_bounds.end_ts
    GROUP BY oi.category_name_snapshot
    ORDER BY revenue DESC, category_name ASC
  ) cb;

  RETURN jsonb_build_object(
    'period', p_period,
    'start_at', v_bounds.start_ts,
    'end_at', v_bounds.end_ts,
    'paid_orders_count', v_paid_orders,
    'total_cups_sold', v_total_cups,
    'total_revenue', v_total_revenue,
    'aov', CASE WHEN v_paid_orders > 0 THEN ROUND(v_total_revenue::numeric / v_paid_orders)::integer ELSE 0 END,
    'has_previous_data', v_prev_orders > 0,
    'previous_orders_count', CASE WHEN v_prev_orders > 0 THEN v_prev_orders ELSE NULL END,
    'previous_cups_sold', CASE WHEN v_prev_orders > 0 THEN v_prev_cups ELSE NULL END,
    'previous_revenue', CASE WHEN v_prev_orders > 0 THEN v_prev_revenue ELSE NULL END,
    'top_items', v_top_items,
    'slow_moving_items', v_slow_items,
    'variant_preferences', v_variants,
    'peak_hours_wib', v_peak_hours,
    'busiest_days_wib', v_busiest_days,
    'category_breakdown', v_categories
  );
END;
$$;

-- 10. Set/Reset Cashier PIN Hash securely via pgcrypto
CREATE OR REPLACE FUNCTION public.set_profile_pin_hash(
  p_profile_id uuid,
  p_pin text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.is_admin_or_owner() THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Admin atau Owner yang dapat mengatur PIN.';
  END IF;

  IF p_pin IS NULL OR p_pin !~ '^\d{4,6}$' THEN
    RAISE EXCEPTION 'PIN harus berupa 4 sampai 6 digit angka.';
  END IF;

  UPDATE public.profiles
  SET
    pin_hash = crypt(p_pin, gen_salt('bf')),
    pin_failed_attempts = 0,
    pin_locked_until = NULL,
    updated_at = now()
  WHERE id = p_profile_id AND role = 'cashier';
END;
$$;
