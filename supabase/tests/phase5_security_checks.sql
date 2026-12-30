-- Phase 5 security verification script (rolled back).
-- Run after applying 20261230040000_phase5_trust_notifications.sql.
begin;

do $$
declare
  v_admin uuid;
  v_buyer uuid;
  v_seller uuid;
  v_seller2 uuid;
  v_listing uuid;
  v_order_pending uuid;
  v_order_done uuid;
  v_review public.reviews;
  v_notif_id uuid;
  v_cnt integer;
begin
  select id into v_admin from public.profiles where role = 'admin' limit 1;
  select id into v_buyer from auth.users where email = 'buyer1@injera.test';
  select id into v_seller from auth.users where email = 'seller1@injera.test';
  select id into v_seller2 from auth.users where email = 'seller2@injera.test';

  insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty, status)
  values (v_seller, 'P5 Review Item', 'food-spices', 'UK', 'London', 10, 'pack', 20, 'active')
  returning id into v_listing;

  -- Buyer places two orders -> seller should get trigger notifications.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);

  v_order_pending := public.place_order(jsonb_build_array(jsonb_build_object('listing_id', v_listing, 'quantity', 1)), 'pickup', '', 'bank-transfer', '');
  v_order_done := public.place_order(jsonb_build_array(jsonb_build_object('listing_id', v_listing, 'quantity', 1)), 'pickup', '', 'bank-transfer', '');

  -- 1. Cannot review a pending order.
  begin
    perform public.submit_order_review(v_order_pending, 5, 'Too early');
    raise exception 'FAIL: buyer reviewed non-completed order!';
  exception when invalid_parameter_value then null;
  end;

  -- 1b. Buyer cancels pending order -> seller receives order_cancelled notification.
  perform public.update_order_status(v_order_pending, 'cancelled', null);
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller, 'role', 'authenticated')::text, true);
  if not exists (
    select 1 from public.notifications
    where user_id = v_seller and kind = 'order_cancelled'
  ) then
    raise exception 'FAIL: seller did not receive order_cancelled notification!';
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);

  -- 2. Direct INSERT into reviews and notifications blocked.
  begin
    insert into public.reviews (order_id, buyer_id, seller_id, rating, comment)
    values (v_order_done, v_buyer, v_seller, 5, 'Spoof');
    raise exception 'FAIL: buyer inserted review directly!';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.notifications (user_id, kind, title)
    values (v_seller, 'order_placed', 'Fake notif');
    raise exception 'FAIL: buyer inserted notification directly!';
  exception when insufficient_privilege then null;
  end;

  -- Complete order as seller.
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller, 'role', 'authenticated')::text, true);
  perform public.update_order_status(v_order_done, 'confirmed', null);
  perform public.update_order_status(v_order_done, 'ready', null);
  perform public.update_order_status(v_order_done, 'completed', 'paid');

  -- 3. Wrong seller cannot reply; buyer submits one valid review; duplicate review rejected.
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);
  v_review := public.submit_order_review(v_order_done, 5, 'Amazing injera!');

  begin
    perform public.submit_order_review(v_order_done, 1, 'Second review');
    raise exception 'FAIL: duplicate review allowed!';
  exception when unique_violation then null;
  end;

  -- Anon reads review cleanly (no permission denied on profiles).
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  select count(*) into v_cnt from public.reviews where id = v_review.id;
  if v_cnt <> 1 then
    raise exception 'FAIL: anon could not read active review!';
  end if;

  -- Seller2 cannot reply to seller1's review.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller2, 'role', 'authenticated')::text, true);
  begin
    perform public.reply_to_review(v_review.id, 'Wrong seller');
    raise exception 'FAIL: wrong seller replied!';
  exception when insufficient_privilege then null;
  end;

  -- Seller1 replies; rating and comment stay unchanged.
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller, 'role', 'authenticated')::text, true);
  v_review := public.reply_to_review(v_review.id, 'Thank you!');
  if v_review.rating <> 5 or v_review.comment <> 'Amazing injera!' or v_review.seller_reply <> 'Thank you!' then
    raise exception 'FAIL: reply mutated review fields!';
  end if;

  -- 4. Notifications exist for seller; buyer cannot read seller's notifications; seller can only mark is_read.
  select id into v_notif_id from public.notifications where user_id = v_seller limit 1;
  if v_notif_id is null then
    raise exception 'FAIL: trigger did not create notification for seller!';
  end if;

  update public.notifications set is_read = true where id = v_notif_id;
  begin
    update public.notifications set title = 'Hacked' where id = v_notif_id;
    raise exception 'FAIL: user edited notification title!';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);
  select count(*) into v_cnt from public.notifications where user_id = v_seller;
  if v_cnt <> 0 then
    raise exception 'FAIL: buyer read seller notifications!';
  end if;

  -- 5. Suspended seller reviews are hidden from anon.
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.admin_set_user_suspended(v_seller, true, 'P5 test');

  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  select count(*) into v_cnt from public.reviews where id = v_review.id;
  if v_cnt <> 0 then
    raise exception 'FAIL: anon saw suspended seller review!';
  end if;

  raise notice 'ALL_PHASE5_SECURITY_CHECKS_PASSED';
end;
$$;

rollback;
