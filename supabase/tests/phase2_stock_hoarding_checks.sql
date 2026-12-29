-- Phase 2 stock-hoarding limit verification (rolled back; run after applying 20261230010000_phase2_stock_hoarding_limit.sql).
begin;

do $$
declare
  v_buyer1 uuid;
  v_seller1 uuid;
  v_listing uuid;
begin
  select id into v_buyer1 from auth.users where email = 'buyer1@injera.test';
  select id into v_seller1 from auth.users where email = 'seller1@injera.test';

  insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty, max_per_buyer, fulfillment, status)
  values (v_seller1, 'Hoard Test Injera', 'food-spices', 'UK', 'London', 10, 'pack', 50, 4, 'both', 'active')
  returning id into v_listing;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer1, 'role', 'authenticated')::text, true);

  -- 1. Ordering 2 then 2 hits max_per_buyer = 4 (succeeds).
  perform public.place_order(jsonb_build_array(jsonb_build_object('listing_id', v_listing, 'quantity', 2)), 'pickup', '', 'bank-transfer', '');
  perform public.place_order(jsonb_build_array(jsonb_build_object('listing_id', v_listing, 'quantity', 2)), 'pickup', '', 'bank-transfer', '');

  -- 2. Ordering 1 more exceeds max_per_buyer = 4 (must reject).
  begin
    perform public.place_order(jsonb_build_array(jsonb_build_object('listing_id', v_listing, 'quantity', 1)), 'pickup', '', 'bank-transfer', '');
    raise exception 'FAIL: buyer exceeded max_per_buyer!';
  exception when invalid_parameter_value then null;
  end;

  -- 3. Raising max_per_buyer still enforces max 3 pending orders per seller.
  perform set_config('role', 'postgres', true);
  update public.listings set max_per_buyer = 20 where id = v_listing;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer1, 'role', 'authenticated')::text, true);

  perform public.place_order(jsonb_build_array(jsonb_build_object('listing_id', v_listing, 'quantity', 1)), 'pickup', '', 'bank-transfer', '');
  begin
    perform public.place_order(jsonb_build_array(jsonb_build_object('listing_id', v_listing, 'quantity', 1)), 'pickup', '', 'bank-transfer', '');
    raise exception 'FAIL: buyer placed 4th pending order with same seller!';
  exception when invalid_parameter_value then null;
  end;

  raise notice 'ALL_PHASE2_HOARDING_CHECKS_PASSED';
end;
$$;

rollback;
