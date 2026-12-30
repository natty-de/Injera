-- Phase 2 stock-hoarding limit verification (rolled back).
begin;

do $$
declare
  v_buyer1 uuid;
  v_seller1 uuid;
  v_default_listing uuid;
  v_limited_listing uuid;
  v_default_limit integer;
begin
  select id into v_buyer1 from auth.users where email = 'buyer1@injera.test';
  select id into v_seller1 from auth.users where email = 'seller1@injera.test';

  if v_buyer1 is null or v_seller1 is null then
    raise exception 'Test accounts missing (@injera.test).';
  end if;

  -- Listing with DEFAULT max_per_buyer (must be 50).
  insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty, fulfillment, status)
  values (v_seller1, 'Default Limit Teff', 'food-spices', 'UK', 'London', 10, 'pack', 60, 'both', 'active')
  returning id, max_per_buyer into v_default_listing, v_default_limit;

  if v_default_limit <> 50 then
    raise exception 'FAIL: expected default max_per_buyer = 50, got %', v_default_limit;
  end if;

  -- Listing with custom seller limit max_per_buyer = 4.
  insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty, max_per_buyer, fulfillment, status)
  values (v_seller1, 'Limited Spice Pack', 'food-spices', 'UK', 'London', 8, 'jar', 50, 4, 'both', 'active')
  returning id into v_limited_listing;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer1, 'role', 'authenticated')::text, true);

  -- 1. Ordering 15 passes by default (max_per_buyer = 50).
  perform public.place_order(
    jsonb_build_array(jsonb_build_object('listing_id', v_default_listing, 'quantity', 15)),
    'pickup', '', 'bank-transfer', ''
  );

  -- 2. Ordering 5 of the seller-limited listing (max_per_buyer = 4) fails.
  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_limited_listing, 'quantity', 5)),
      'pickup', '', 'bank-transfer', ''
    );
    raise exception 'FAIL: buyer exceeded seller max_per_buyer = 4!';
  exception when invalid_parameter_value then null;
  end;

  -- 3. Ordering 4 (within limit) passes, then 1 more fails (4 + 1 > 4).
  perform public.place_order(
    jsonb_build_array(jsonb_build_object('listing_id', v_limited_listing, 'quantity', 4)),
    'pickup', '', 'bank-transfer', ''
  );
  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_limited_listing, 'quantity', 1)),
      'pickup', '', 'bank-transfer', ''
    );
    raise exception 'FAIL: buyer bypassed seller max_per_buyer via second order!';
  exception when invalid_parameter_value then null;
  end;

  -- 4. 3rd pending order with same seller passes, 4th fails.
  perform public.place_order(
    jsonb_build_array(jsonb_build_object('listing_id', v_default_listing, 'quantity', 1)),
    'pickup', '', 'bank-transfer', ''
  );
  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_default_listing, 'quantity', 1)),
      'pickup', '', 'bank-transfer', ''
    );
    raise exception 'FAIL: buyer placed 4th pending order with same seller!';
  exception when invalid_parameter_value then null;
  end;

end;
$$;

select 'ALL_PHASE2_HOARDING_CHECKS_PASSED' as result;

rollback;
