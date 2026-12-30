-- Phase 6 security verification script (rolled back).
-- Run after applying 20261230050000_phase6_preorders_storage.sql.
begin;

do $$
declare
  v_admin uuid;
  v_buyer uuid;
  v_seller uuid;
  v_listing uuid;
  v_batch uuid;
  v_hidden_batch uuid;
  v_default_limit integer;
  v_res1 public.preorder_reservations;
  v_res2 public.preorder_reservations;
  v_cnt integer;
  v_i integer;
begin
  select id into v_admin from public.profiles where role = 'admin' limit 1;
  select id into v_buyer from auth.users where email = 'buyer1@injera.test';
  select id into v_seller from auth.users where email = 'seller1@injera.test';

  insert into public.listings (seller_id, title, category, region, city, price, unit, stock_qty, status, collection_slug, order_by_date)
  values (v_seller, 'Fasika Bundle', 'mix', 'UK', 'London', 30, 'box', 10, 'active', 'fasika', '2027-04-20')
  returning id into v_listing;

  -- Check default max_per_buyer = 5 on preorder_batches.
  insert into public.preorder_batches (seller_id, title, bake_day, order_by_at, price, region, unit, max_qty, status)
  values (v_seller, 'Friday Teff Batch', 'Friday', now() + interval '3 days', 12.50, 'UK', 'pack of 10', 10, 'open')
  returning id, max_per_buyer into v_batch, v_default_limit;

  if v_default_limit <> 5 then
    raise exception 'FAIL: expected default preorder max_per_buyer = 5, got %', v_default_limit;
  end if;

  insert into public.preorder_batches (seller_id, title, bake_day, order_by_at, price, region, unit, max_qty, status, is_hidden)
  values (v_seller, 'Hidden Batch', 'Friday', now() + interval '3 days', 12, 'UK', 'pack of 10', 5, 'open', true)
  returning id into v_hidden_batch;

  -- 1. Anon can read open active batch and cannot read hidden batch.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  select count(*) into v_cnt from public.preorder_batches where id = v_batch;
  if v_cnt <> 1 then raise exception 'FAIL: anon could not read active batch!'; end if;
  select count(*) into v_cnt from public.preorder_batches where id = v_hidden_batch;
  if v_cnt <> 0 then raise exception 'FAIL: anon saw hidden batch!'; end if;

  -- 2. Listing photos: reject external URL, reject wrong owner folder, allow 5, reject 6th.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller, 'role', 'authenticated')::text, true);

  begin
    insert into public.listing_photos (listing_id, owner_id, url, sort_order)
    values (v_listing, v_seller, 'https://evil.example/fake.jpg', 0);
    raise exception 'FAIL: external photo URL accepted!';
  exception when check_violation or insufficient_privilege then null;
  end;

  begin
    insert into public.listing_photos (listing_id, owner_id, url, sort_order)
    values (v_listing, v_seller, 'https://wxbobigbsckfipukggfe.supabase.co/storage/v1/object/public/listing-images/' || v_buyer::text || '/x.jpg', 0);
    raise exception 'FAIL: wrong-owner folder photo URL accepted!';
  exception when insufficient_privilege then null;
  end;

  for v_i in 1..5 loop
    insert into public.listing_photos (listing_id, owner_id, url, sort_order)
    values (
      v_listing,
      v_seller,
      'https://wxbobigbsckfipukggfe.supabase.co/storage/v1/object/public/listing-images/' || v_seller::text || '/photo-' || v_i || '.webp',
      v_i - 1
    );
  end loop;

  begin
    insert into public.listing_photos (listing_id, owner_id, url, sort_order)
    values (
      v_listing,
      v_seller,
      'https://wxbobigbsckfipukggfe.supabase.co/storage/v1/object/public/listing-images/' || v_seller::text || '/photo-6.webp',
      5
    );
    raise exception 'FAIL: 6th listing photo allowed!';
  exception when invalid_parameter_value then null;
  end;

  -- 3. Buyer reserves 3 then 2 (= 5), saves unit_price=12.50 & buyer_name, 1 more hits per-buyer limit 5.
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);

  begin
    insert into public.preorder_reservations (batch_id, buyer_id, quantity, unit_price)
    values (v_batch, v_buyer, 1, 0);
    raise exception 'FAIL: direct insert into preorder_reservations allowed!';
  exception when insufficient_privilege then null;
  end;

  v_res1 := public.reserve_preorder(v_batch, 3, 'Double wrap');
  v_res2 := public.reserve_preorder(v_batch, 2, 'Extra warm');

  if v_res1.unit_price <> 12.50 or v_res1.buyer_name = '' then
    raise exception 'FAIL: unit_price/buyer_name not stamped (price=%, name=%)', v_res1.unit_price, v_res1.buyer_name;
  end if;

  if (select reserved_qty from public.preorder_batches where id = v_batch) <> 5 then
    raise exception 'FAIL: reserved_qty not incremented to 5!';
  end if;

  begin
    perform public.reserve_preorder(v_batch, 1, 'Over buyer limit 5');
    raise exception 'FAIL: buyer exceeded per-buyer preorder limit!';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform public.reserve_preorder(v_hidden_batch, 1, 'Hidden batch');
    raise exception 'FAIL: reserved hidden batch!';
  exception when invalid_parameter_value then null;
  end;

  -- Cancel v_res1 twice -> frees 3 places ONCE (5 -> 2).
  perform public.cancel_preorder(v_res1.id);
  perform public.cancel_preorder(v_res1.id);
  if (select reserved_qty from public.preorder_batches where id = v_batch) <> 2 then
    raise exception 'FAIL: double cancel corrupted reserved_qty!';
  end if;

  -- Seller sees who reserved what + receives both preorder_reserved and preorder_cancelled notifications.
  perform set_config('request.jwt.claims', json_build_object('sub', v_seller, 'role', 'authenticated')::text, true);
  if (select count(*) from public.preorder_reservations where batch_id = v_batch) <> 2 then
    raise exception 'FAIL: seller could not see reservations on own batch!';
  end if;
  if not exists (select 1 from public.notifications where user_id = v_seller and kind = 'preorder_reserved') then
    raise exception 'FAIL: seller did not receive preorder_reserved notification!';
  end if;
  if not exists (select 1 from public.notifications where user_id = v_seller and kind = 'preorder_cancelled') then
    raise exception 'FAIL: seller did not receive preorder_cancelled notification!';
  end if;

  -- 4. Suspended buyer cannot reserve.
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.admin_set_user_suspended(v_buyer, true, 'P6 test');
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);
  begin
    perform public.reserve_preorder(v_batch, 1, 'Suspended');
    raise exception 'FAIL: suspended buyer reserved batch!';
  exception when insufficient_privilege then null;
  end;

  raise notice 'ALL_PHASE6_SECURITY_CHECKS_PASSED';
end;
$$;

rollback;
