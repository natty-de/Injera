-- Phase 1 security verification script.
-- Tests every attack vector AND every normal happy path using real auth.uid() simulation.
-- Always ends with ROLLBACK so zero test data persists in the database.

begin;

do $$
declare
  v_buyer1 uuid;
  v_buyer2 uuid;
  v_seller1 uuid;
  v_seller2 uuid;
  v_listing_s1 uuid;
  v_listing_s2 uuid;
  v_order_id uuid;
  v_demand_id uuid;
  v_offer1_id uuid;
  v_offer2_id uuid;
  v_stock_before integer;
  v_stock_after integer;
  v_order public.orders;
  v_offer public.demand_offers;
  v_name text;
begin
  select id into v_buyer1 from auth.users where email = 'buyer1@injera.test';
  select id into v_buyer2 from auth.users where email = 'buyer2@injera.test';
  select id into v_seller1 from auth.users where email = 'seller1@injera.test';
  select id into v_seller2 from auth.users where email = 'seller2@injera.test';

  if v_buyer1 is null or v_buyer2 is null or v_seller1 is null or v_seller2 is null then
    raise exception 'Test accounts missing (@injera.test).';
  end if;

  -- Seed temporary listings & demand as postgres (rolled back at end).
  insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty, fulfillment, status)
  values (v_seller1, 'Phase1 Test Teff', 'food-spices', 'UK', 'London', 12.50, 'pack', 5, 'both', 'active')
  returning id into v_listing_s1;

  insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty, fulfillment, status)
  values (v_seller2, 'Phase1 Test Shiro', 'food-spices', 'UK', 'London', 8.00, 'jar', 5, 'pickup', 'active')
  returning id into v_listing_s2;

  insert into public.demands (buyer_id, title, category, region, city, status)
  values (v_buyer1, 'Phase1 Test Demand', 'food-spices', 'UK', 'London', 'open')
  returning id into v_demand_id;

  -- 1. Profile rename works without infinite recursion; role update rejected.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer1, 'role', 'authenticated')::text, true);

  update public.profiles set full_name = 'Buyer One Renamed' where id = v_buyer1;
  select full_name into v_name from public.profiles where id = v_buyer1;
  if v_name <> 'Buyer One Renamed' then
    raise exception 'FAIL: profile rename did not persist (got %)', v_name;
  end if;

  begin
    update public.profiles set role = 'admin' where id = v_buyer1;
    raise exception 'FAIL: buyer escalated role to admin!';
  exception when insufficient_privilege then null;
  end;

  -- 2. Direct INSERT into orders & order_items rejected for buyer.
  begin
    insert into public.orders (buyer_id, seller_id, region, fulfillment, payment_status, status, total)
    values (v_buyer1, v_seller1, 'UK', 'pickup', 'paid', 'completed', 0.01);
    raise exception 'FAIL: buyer inserted order directly!';
  exception when insufficient_privilege then null;
  end;

  -- 3. Normal place_order succeeds, ignores fake totals, starts pending/pending, subtracts stock.
  v_order_id := public.place_order(
    jsonb_build_array(jsonb_build_object('listing_id', v_listing_s1, 'quantity', 2)),
    'pickup',
    '',
    'bank-transfer',
    'Please hold till Friday'
  );

  select * into v_order from public.orders where id = v_order_id;
  if v_order.total <> 25.00 or v_order.status <> 'pending' or v_order.payment_status <> 'pending' then
    raise exception 'FAIL: place_order created wrong state: total=%, status=%, pay=%',
      v_order.total, v_order.status, v_order.payment_status;
  end if;

  select stock_qty into v_stock_after from public.listings where id = v_listing_s1;
  if v_stock_after <> 3 then
    raise exception 'FAIL: expected stock 3 after ordering 2, got %', v_stock_after;
  end if;

  -- 4. Direct INSERT into order_items rejected.
  begin
    insert into public.order_items (order_id, listing_id, title, unit, unit_price, quantity)
    values (v_order_id, v_listing_s1, 'Spoofed', 'each', 0, 99);
    raise exception 'FAIL: buyer inserted order_items directly!';
  exception when insufficient_privilege then null;
  end;

  -- 5. Direct UPDATE on orders rejected.
  begin
    update public.orders set payment_status = 'paid', status = 'completed' where id = v_order_id;
    raise exception 'FAIL: buyer updated orders directly!';
  exception when insufficient_privilege then null;
  end;

  -- 6. place_order rejects delivery without address, multi-seller, incompatible fulfillment, over-stock.
  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_listing_s1, 'quantity', 1)),
      'delivery', '   ', 'bank-transfer', ''
    );
    raise exception 'FAIL: delivery without address allowed!';
  exception when data_exception or invalid_parameter_value then null;
  end;

  begin
    perform public.place_order(
      jsonb_build_array(
        jsonb_build_object('listing_id', v_listing_s1, 'quantity', 1),
        jsonb_build_object('listing_id', v_listing_s2, 'quantity', 1)
      ),
      'pickup', '', 'bank-transfer', ''
    );
    raise exception 'FAIL: multi-seller order allowed!';
  exception when data_exception or invalid_parameter_value then null;
  end;

  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_listing_s2, 'quantity', 1)),
      'delivery', '10 High St', 'bank-transfer', ''
    );
    raise exception 'FAIL: incompatible fulfillment allowed!';
  exception when data_exception or invalid_parameter_value then null;
  end;

  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_listing_s1, 'quantity', 99)),
      'pickup', '', 'bank-transfer', ''
    );
    raise exception 'FAIL: over-stock order allowed!';
  exception when data_exception or invalid_parameter_value then null;
  end;

  -- Duplicate listing_id in same call cannot bypass stock (2 + 2 > 3 left).
  begin
    perform public.place_order(
      jsonb_build_array(
        jsonb_build_object('listing_id', v_listing_s1, 'quantity', 2),
        jsonb_build_object('listing_id', v_listing_s1, 'quantity', 2)
      ),
      'pickup', '', 'bank-transfer', ''
    );
    raise exception 'FAIL: duplicate listing_id bypassed stock check!';
  exception when data_exception or invalid_parameter_value then null;
  end;

  -- 7. Buyer cannot mark own order paid or confirmed.
  begin
    perform public.update_order_status(v_order_id, 'confirmed', 'paid');
    raise exception 'FAIL: buyer confirmed/paid own order!';
  exception when insufficient_privilege then null;
  end;

  -- 8. Buyer cancels pending order -> stock returns ONCE (3 -> 5).
  v_order := public.update_order_status(v_order_id, 'cancelled', null);
  select stock_qty into v_stock_after from public.listings where id = v_listing_s1;
  if v_order.status <> 'cancelled' or v_stock_after <> 5 then
    raise exception 'FAIL: cancel did not restore stock once (status=%, stock=%)', v_order.status, v_stock_after;
  end if;

  -- Re-cancelling cancelled order does NOT double-restore stock.
  perform public.update_order_status(v_order_id, 'cancelled', null);
  select stock_qty into v_stock_after from public.listings where id = v_listing_s1;
  if v_stock_after <> 5 then
    raise exception 'FAIL: double cancel inflated stock to %!', v_stock_after;
  end if;

  -- 8b. Seller full lifecycle: pending -> confirmed -> ready -> completed + mark paid.
  declare
    v_order2_id uuid;
    v_offer3_id uuid;
  begin
    v_order2_id := public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_listing_s1, 'quantity', 1)),
      'delivery', '22 Baker St, London', 'bank-transfer', ''
    );
    perform set_config('request.jwt.claims', json_build_object('sub', v_seller1, 'role', 'authenticated')::text, true);

    begin
      perform public.update_order_status(v_order2_id, 'completed', 'paid');
      raise exception 'FAIL: seller skipped pending -> completed!';
    exception when invalid_parameter_value then null;
    end;

    perform public.update_order_status(v_order2_id, 'confirmed', null);
    perform public.update_order_status(v_order2_id, 'ready', null);
    v_order := public.update_order_status(v_order2_id, 'completed', 'paid');
    if v_order.status <> 'completed' or v_order.payment_status <> 'paid' then
      raise exception 'FAIL: seller lifecycle ended wrong: %, %', v_order.status, v_order.payment_status;
    end if;

    -- Also verify decline_offer works for demand owner (restoring buyer1 context after).
    perform set_config('request.jwt.claims', json_build_object('sub', v_seller2, 'role', 'authenticated')::text, true);
    insert into public.demand_offers (demand_id, seller_id, price, region, message)
    values (v_demand_id, v_seller2, 9, 'UK', 'Offer 3')
    returning id into v_offer3_id;

    perform set_config('request.jwt.claims', json_build_object('sub', v_buyer1, 'role', 'authenticated')::text, true);
    v_offer := public.decline_offer(v_offer3_id);
    if v_offer.status <> 'declined' then
      raise exception 'FAIL: offer3 not declined!';
    end if;
  end;

  -- 9. Seller places order on own listing -> blocked.
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller1, 'role', 'authenticated')::text, true);
  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_listing_s1, 'quantity', 1)),
      'pickup', '', 'bank-transfer', ''
    );
    raise exception 'FAIL: seller ordered own listing!';
  exception when insufficient_privilege then null;
  end;

  -- 10. Seller cannot spoof seller_name on listing UPDATE (blocked by column-level grant in Phase 4, or trigger in Phase 1).
  begin
    update public.listings set seller_name = 'Fake Admin' where id = v_listing_s1;
    select seller_name into v_name from public.listings where id = v_listing_s1;
    if v_name = 'Fake Admin' then
      raise exception 'FAIL: seller spoofed seller_name on UPDATE!';
    end if;
  exception when insufficient_privilege then null;
  end;

  -- 11. Seller cannot insert offer with status = 'accepted'.
  begin
    insert into public.demand_offers (demand_id, seller_id, price, region, status)
    values (v_demand_id, v_seller1, 10, 'UK', 'accepted');
    raise exception 'FAIL: seller inserted pre-accepted offer!';
  exception when insufficient_privilege then null;
  end;

  -- 12. Valid pending offers from seller1 and seller2.
  insert into public.demand_offers (demand_id, seller_id, price, region, message)
  values (v_demand_id, v_seller1, 11, 'UK', 'Offer 1')
  returning id into v_offer1_id;

  -- Direct UPDATE on demand_offers rejected.
  begin
    update public.demand_offers set price = 1, status = 'accepted' where id = v_offer1_id;
    raise exception 'FAIL: seller directly updated demand_offer!';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', v_seller2, 'role', 'authenticated')::text, true);
  insert into public.demand_offers (demand_id, seller_id, price, region, message)
  values (v_demand_id, v_seller2, 10, 'UK', 'Offer 2')
  returning id into v_offer2_id;

  -- Non-owner cannot accept offer.
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer2, 'role', 'authenticated')::text, true);
  begin
    perform public.accept_offer(v_offer1_id);
    raise exception 'FAIL: non-owner accepted offer!';
  exception when insufficient_privilege then null;
  end;

  -- Demand owner accepts offer1 -> offer1 accepted, offer2 declined, demand fulfilled.
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer1, 'role', 'authenticated')::text, true);
  v_offer := public.accept_offer(v_offer1_id);
  if v_offer.status <> 'accepted' then
    raise exception 'FAIL: offer1 not accepted!';
  end if;
  if (select status from public.demand_offers where id = v_offer2_id) <> 'declined' then
    raise exception 'FAIL: sibling offer2 not declined!';
  end if;
  if (select status from public.demands where id = v_demand_id) <> 'fulfilled' then
    raise exception 'FAIL: demand not marked fulfilled!';
  end if;

  -- 12b. Cannot insert new offer onto fulfilled demand.
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller1, 'role', 'authenticated')::text, true);
  begin
    insert into public.demand_offers (demand_id, seller_id, price, region, message)
    values (v_demand_id, v_seller1, 10, 'UK', 'Late offer');
    raise exception 'FAIL: offer inserted on fulfilled demand!';
  exception when insufficient_privilege then null;
  end;

  -- 13. Anon cannot execute RPCs.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_listing_s1, 'quantity', 1)),
      'pickup', '', 'bank-transfer', ''
    );
    raise exception 'FAIL: anon executed place_order!';
  exception when insufficient_privilege then null;
  end;

  raise notice 'ALL PHASE 1 SECURITY CHECKS PASSED';
end;
$$;

rollback;
