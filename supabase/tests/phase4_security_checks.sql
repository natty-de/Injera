-- Phase 4 security verification script (rolled back).
-- Run after applying 20261230030000_phase4_roles_and_admin.sql.
begin;

do $$
declare
  v_admin uuid;
  v_buyer uuid;
  v_seller uuid;
  v_listing uuid;
  v_demand uuid;
  v_app_id uuid;
  v_report_id uuid;
  v_counts jsonb;
  v_log_count integer;
begin
  select id into v_admin from public.profiles where role = 'admin' limit 1;
  select id into v_buyer from auth.users where email = 'buyer1@injera.test';
  select id into v_seller from auth.users where email = 'seller1@injera.test';

  if v_admin is null or v_buyer is null or v_seller is null then
    raise exception 'Required accounts missing.';
  end if;

  insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty, status)
  values (v_seller, 'P4 Test Item', 'food-spices', 'UK', 'London', 10, 'pack', 10, 'active')
  returning id into v_listing;

  insert into public.shops (owner_id, shop_name, region, city)
  values (v_seller, 'P4 Test Shop', 'UK', 'London')
  on conflict (owner_id) do nothing;

  insert into public.demands (buyer_id, title, category, region, city, status)
  values (v_buyer, 'P4 Test Demand', 'food-spices', 'UK', 'London', 'open')
  returning id into v_demand;

  -- 1. Buyer cannot set own role or is_suspended, nor call admin RPCs.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);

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

  begin
    perform public.admin_set_user_suspended(v_seller, true, 'hack');
    raise exception 'FAIL: buyer suspended seller!';
  exception when insufficient_privilege then null;
  end;

  -- Buyer submits seller application + report.
  insert into public.seller_applications (user_id, shop_name, region, city, contact_app)
  values (v_buyer, 'Buyer Future Shop', 'UK', 'London', 'WhatsApp')
  returning id into v_app_id;

  insert into public.reports (reporter_id, target_type, target_id, reason)
  values (v_buyer, 'listing', v_listing, 'Suspicious item description')
  returning id into v_report_id;

  -- Buyer cannot read audit log.
  select count(*) into v_log_count from public.admin_audit_log;
  if v_log_count <> 0 then
    raise exception 'FAIL: buyer saw audit log rows!';
  end if;

  -- 2. Seller cannot set is_verified on shop or is_hidden on listing.
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller, 'role', 'authenticated')::text, true);
  begin
    update public.shops set is_verified = true where owner_id = v_seller;
    raise exception 'FAIL: seller self-verified shop!';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.listings set is_hidden = false where id = v_listing;
    raise exception 'FAIL: seller edited is_hidden!';
  exception when insufficient_privilege then null;
  end;

  -- 3. Admin verifies shop, hides listing, suspends buyer, approves application, resolves report.
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);

  v_counts := public.admin_get_dashboard_counts();
  if (v_counts ->> 'open_reports')::integer < 1 then
    raise exception 'FAIL: expected >= 1 open report in counts';
  end if;

  perform public.admin_set_shop_verified(v_seller, true);
  perform public.admin_set_listing_hidden(v_listing, true, 'Moderation test');
  perform public.admin_set_user_suspended(v_buyer, true, 'Abuse test');
  perform public.admin_resolve_report(v_report_id, 'resolved', 'Handled');

  if not (select is_verified from public.shops where owner_id = v_seller) then
    raise exception 'FAIL: shop was not verified';
  end if;
  if not (select is_hidden from public.listings where id = v_listing) then
    raise exception 'FAIL: listing was not hidden';
  end if;

  -- Audit log must have recorded all 4 actions.
  select count(*) into v_log_count from public.admin_audit_log;
  if v_log_count < 4 then
    raise exception 'FAIL: expected >= 4 audit log rows, got %', v_log_count;
  end if;

  -- 4. Suspended buyer cannot order or post demands.
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);
  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('listing_id', v_listing, 'quantity', 1)),
      'pickup', '', 'bank-transfer', ''
    );
    raise exception 'FAIL: suspended buyer placed order!';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.demands (buyer_id, title, category, region, city)
    values (v_buyer, 'Blocked Demand', 'food-spices', 'UK', 'London');
    raise exception 'FAIL: suspended buyer posted demand!';
  exception when insufficient_privilege then null;
  end;

  -- 5. Suspended seller cannot list or send offers.
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.admin_set_user_suspended(v_seller, true, 'Seller abuse test');
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller, 'role', 'authenticated')::text, true);
  begin
    insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty)
    values (v_seller, 'Blocked Listing', 'food-spices', 'UK', 'London', 5, 'each', 5);
    raise exception 'FAIL: suspended seller created listing!';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.demand_offers (demand_id, seller_id, price, region)
    values (v_demand, v_seller, 10, 'UK');
    raise exception 'FAIL: suspended seller made offer!';
  exception when insufficient_privilege then null;
  end;

  -- 6. Admin approves seller application -> buyer promoted to seller.
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.admin_decide_seller_application(v_app_id, 'approved', 'Welcome');
  if (select role from public.profiles where id = v_buyer) <> 'seller' then
    raise exception 'FAIL: approved applicant was not promoted to seller!';
  end if;

  raise notice 'ALL_PHASE4_SECURITY_CHECKS_PASSED';
end;
$$;

rollback;
