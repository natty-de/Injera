-- Phase 4 security verification script (rolled back).
-- Run after applying 20261230030000_phase4_roles_and_admin.sql.
begin;

do $$
declare
  v_admin uuid;
  v_buyer uuid;
  v_seller uuid;
  v_seller2 uuid;
  v_new_uid uuid := gen_random_uuid();
  v_listing uuid;
  v_listing2 uuid;
  v_demand uuid;
  v_hidden_demand uuid;
  v_offer_s1 uuid;
  v_offer_hidden uuid;
  v_app_id uuid;
  v_report_id uuid;
  v_counts jsonb;
  v_log_count integer;
  v_cnt integer;
begin
  select id into v_admin from public.profiles where role = 'admin' limit 1;
  select id into v_buyer from auth.users where email = 'buyer1@injera.test';
  select id into v_seller from auth.users where email = 'seller1@injera.test';
  select id into v_seller2 from auth.users where email = 'seller2@injera.test';

  if v_admin is null or v_buyer is null or v_seller is null or v_seller2 is null then
    raise exception 'Required accounts missing (@injera.test + admin).';
  end if;

  -- Seed listings, demands, and offers.
  insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty, status)
  values (v_seller, 'P4 Active Item', 'food-spices', 'UK', 'London', 10, 'pack', 10, 'active')
  returning id into v_listing;

  insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty, status)
  values (v_seller2, 'P4 Seller2 Item', 'food-spices', 'UK', 'London', 12, 'pack', 10, 'active')
  returning id into v_listing2;

  insert into public.demands (buyer_id, title, category, region, city, status)
  values (v_buyer, 'P4 Open Demand', 'food-spices', 'UK', 'London', 'open')
  returning id into v_demand;

  insert into public.demands (buyer_id, title, category, region, city, status)
  values (v_buyer, 'P4 Hidden Demand', 'food-spices', 'UK', 'London', 'open')
  returning id into v_hidden_demand;

  -- 0. Every new sign-up (even with requested_role='seller' in metadata) starts as buyer.
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (
    v_new_uid,
    'new-signup-check@injera.test',
    jsonb_build_object('full_name', 'New Signup', 'requested_role', 'seller'),
    'authenticated',
    'authenticated'
  );
  if (select role from public.profiles where id = v_new_uid) <> 'buyer' then
    raise exception 'FAIL: new sign-up with requested_role=seller did NOT become buyer!';
  end if;
  -- Existing sellers keep their role.
  if (select role from public.profiles where id = v_seller) <> 'seller' then
    raise exception 'FAIL: existing seller lost seller role!';
  end if;

  -- 1. Shop saving: separate INSERT then UPDATE (without owner_id) succeeds; updating owner_id fails.
  delete from public.shops where owner_id = v_seller2;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller2, 'role', 'authenticated')::text, true);

  insert into public.shops (
    owner_id, shop_name, tagline, description, region, city,
    neighborhood, opening_hours, pickup_note, delivery_note, contact_app, contact_handle
  ) values (
    v_seller2, 'Seller Two Kitchen', 'Fresh daily', 'Test shop', 'UK', 'London',
    '', 'Fri', '', '', 'WhatsApp', '@s2'
  );

  update public.shops
  set shop_name = 'Seller Two Kitchen Updated', tagline = 'Even fresher'
  where owner_id = v_seller2;

  if (select shop_name from public.shops where owner_id = v_seller2) <> 'Seller Two Kitchen Updated' then
    raise exception 'FAIL: shop update did not persist!';
  end if;

  begin
    update public.shops set owner_id = v_buyer where owner_id = v_seller2;
    raise exception 'FAIL: seller changed shop owner_id!';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.shops set is_verified = true where owner_id = v_seller2;
    raise exception 'FAIL: seller self-verified shop!';
  exception when insufficient_privilege then null;
  end;

  -- 1b. Anon can read active seller's shop and listing cleanly (no permission denied on profiles).
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  select count(*) into v_cnt from public.shops where owner_id = v_seller2;
  if v_cnt < 1 then
    raise exception 'FAIL: anon could not read active seller shop!';
  end if;
  select count(*) into v_cnt from public.listings where id = v_listing2;
  if v_cnt < 1 then
    raise exception 'FAIL: anon could not read active seller listing!';
  end if;

  -- Valid pending offers from seller1 (active) & seller2 (on hidden demand).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller, 'role', 'authenticated')::text, true);
  insert into public.shops (owner_id, shop_name, region, city)
  values (v_seller, 'Seller One Shop', 'UK', 'London')
  on conflict (owner_id) do nothing;

  insert into public.demand_offers (demand_id, seller_id, price, region, message)
  values (v_demand, v_seller, 9, 'UK', 'Offer from seller1')
  returning id into v_offer_s1;

  -- Offer on hidden demand comes from ACTIVE seller2 so hidden-demand check is tested independently.
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller2, 'role', 'authenticated')::text, true);
  insert into public.demand_offers (demand_id, seller_id, price, region, message)
  values (v_hidden_demand, v_seller2, 9, 'UK', 'Offer on soon-hidden demand')
  returning id into v_offer_hidden;

  -- 2. Buyer saves item, follows shop, tries role/suspension edits & admin RPCs.
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);

  insert into public.saved_items (user_id, listing_id) values (v_buyer, v_listing2);
  insert into public.followed_shops (user_id, seller_id) values (v_buyer, v_seller2);

  begin
    update public.profiles set is_suspended = false, role = 'admin' where id = v_buyer;
    raise exception 'FAIL: buyer edited role/suspension!';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.admin_get_dashboard_counts();
    raise exception 'FAIL: buyer called admin_get_dashboard_counts!';
  exception when insufficient_privilege then null;
  end;

  insert into public.seller_applications (user_id, shop_name, region, city, contact_app)
  values (v_buyer, 'Buyer Future Shop', 'UK', 'London', 'WhatsApp')
  returning id into v_app_id;

  insert into public.reports (reporter_id, target_type, target_id, reason)
  values (v_buyer, 'listing', v_listing, 'Test report')
  returning id into v_report_id;

  select count(*) into v_log_count from public.admin_audit_log;
  if v_log_count <> 0 then
    raise exception 'FAIL: buyer saw audit log rows!';
  end if;

  -- 3. Admin hides listing & hidden_demand, verifies shop, suspends seller1.
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  v_counts := public.admin_get_dashboard_counts();
  if (v_counts ->> 'open_reports')::integer < 1 then
    raise exception 'FAIL: expected >= 1 open report in counts';
  end if;

  perform public.admin_set_shop_verified(v_seller2, true);
  perform public.admin_set_listing_hidden(v_listing2, true, 'Hidden test');
  perform public.admin_set_demand_hidden(v_hidden_demand, true, 'Hidden demand test');
  perform public.admin_set_user_suspended(v_seller, true, 'Seller suspended test');
  perform public.admin_resolve_report(v_report_id, 'resolved', 'Handled');

  select count(*) into v_log_count from public.admin_audit_log;
  if v_log_count < 5 then
    raise exception 'FAIL: expected >= 5 audit log rows, got %', v_log_count;
  end if;

  -- 4. Suspended seller1's listing, shop & offer are hidden from buyer & anon; place_order & accept_offer reject them.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  select count(*) into v_cnt from public.listings where id = v_listing;
  if v_cnt <> 0 then
    raise exception 'FAIL: anon saw suspended seller listing!';
  end if;
  select count(*) into v_cnt from public.shops where owner_id = v_seller;
  if v_cnt <> 0 then
    raise exception 'FAIL: anon saw suspended seller shop!';
  end if;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);
  select count(*) into v_cnt from public.listings where id = v_listing;
  if v_cnt <> 0 then
    raise exception 'FAIL: buyer saw suspended seller listing!';
  end if;
  select count(*) into v_cnt from public.shops where owner_id = v_seller;
  if v_cnt <> 0 then
    raise exception 'FAIL: buyer saw suspended seller shop!';
  end if;
  select count(*) into v_cnt from public.demand_offers where id = v_offer_s1;
  if v_cnt <> 0 then
    raise exception 'FAIL: buyer saw suspended seller offer!';
  end if;

  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_listing, 'quantity', 1)),
      'pickup', '', 'bank-transfer', ''
    );
    raise exception 'FAIL: buyer ordered from suspended seller!';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.accept_offer(v_offer_s1);
    raise exception 'FAIL: buyer accepted offer from suspended seller!';
  exception when insufficient_privilege then null;
  end;

  -- 5. accept_offer rejects hidden demand (even with an active seller).
  begin
    perform public.accept_offer(v_offer_hidden);
    raise exception 'FAIL: buyer accepted offer on hidden demand!';
  exception when invalid_parameter_value then null;
  end;

  -- 6. Active owner cannot delete hidden listing or hidden demand.
  delete from public.demands where id = v_hidden_demand;
  if not exists (select 1 from public.demands where id = v_hidden_demand) then
    raise exception 'FAIL: buyer deleted hidden demand!';
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_seller2, 'role', 'authenticated')::text, true);
  delete from public.listings where id = v_listing2;
  if not exists (select 1 from public.listings where id = v_listing2) then
    raise exception 'FAIL: seller2 deleted hidden listing!';
  end if;

  -- 7. Suspended seller1 cannot create OR delete listings/offers.
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller, 'role', 'authenticated')::text, true);
  begin
    insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty)
    values (v_seller, 'Blocked Listing', 'food-spices', 'UK', 'London', 5, 'each', 5);
    raise exception 'FAIL: suspended seller created listing!';
  exception when insufficient_privilege then null;
  end;

  delete from public.listings where id = v_listing;
  if not exists (select 1 from public.listings where id = v_listing) then
    raise exception 'FAIL: suspended seller deleted own listing!';
  end if;

  delete from public.demand_offers where id = v_offer_s1;
  if not exists (select 1 from public.demand_offers where id = v_offer_s1) then
    raise exception 'FAIL: suspended seller deleted own offer!';
  end if;

  -- 8. Suspended buyer cannot order, post demands, OR delete demand/saved_item/followed_shop.
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.admin_set_user_suspended(v_buyer, true, 'Buyer suspended test');

  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);
  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_listing2, 'quantity', 1)),
      'pickup', '', 'bank-transfer', ''
    );
    raise exception 'FAIL: suspended buyer placed order!';
  exception when insufficient_privilege then null;
  end;

  delete from public.demands where id = v_demand;
  if not exists (select 1 from public.demands where id = v_demand) then
    raise exception 'FAIL: suspended buyer deleted own demand!';
  end if;

  delete from public.saved_items where user_id = v_buyer and listing_id = v_listing2;
  if not exists (select 1 from public.saved_items where user_id = v_buyer and listing_id = v_listing2) then
    raise exception 'FAIL: suspended buyer deleted saved item!';
  end if;

  delete from public.followed_shops where user_id = v_buyer and seller_id = v_seller2;
  if not exists (select 1 from public.followed_shops where user_id = v_buyer and seller_id = v_seller2) then
    raise exception 'FAIL: suspended buyer deleted followed shop!';
  end if;

  -- 9. Admin approves seller application -> buyer promoted to seller.
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.admin_decide_seller_application(v_app_id, 'approved', 'Welcome');
  if (select role from public.profiles where id = v_buyer) <> 'seller' then
    raise exception 'FAIL: approved applicant was not promoted to seller!';
  end if;

  raise notice 'ALL_PHASE4_SECURITY_CHECKS_PASSED';
end;
$$;

rollback;
