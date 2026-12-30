-- Phase 6 security verification script (rolled back).
-- Run after applying 20261230050000_phase6_preorders_storage.sql.
begin;

do $$
declare
  v_admin uuid;
  v_buyer uuid;
  v_seller uuid;
  v_batch uuid;
  v_hidden_batch uuid;
  v_res public.preorder_reservations;
  v_cnt integer;
begin
  select id into v_admin from public.profiles where role = 'admin' limit 1;
  select id into v_buyer from auth.users where email = 'buyer1@injera.test';
  select id into v_seller from auth.users where email = 'seller1@injera.test';

  insert into public.preorder_batches (seller_id, title, bake_day, order_by_at, price, region, unit, max_qty, status)
  values (v_seller, 'Friday Teff Batch', 'Friday', now() + interval '3 days', 12, 'UK', 'pack of 10', 5, 'open')
  returning id into v_batch;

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

  -- 2. Buyer reserves 3, over-limit 3 more fails, direct insert blocked, cancel frees place ONCE.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);

  begin
    insert into public.preorder_reservations (batch_id, buyer_id, quantity)
    values (v_batch, v_buyer, 1);
    raise exception 'FAIL: direct insert into preorder_reservations allowed!';
  exception when insufficient_privilege then null;
  end;

  v_res := public.reserve_preorder(v_batch, 3, 'Please double wrap');
  if (select reserved_qty from public.preorder_batches where id = v_batch) <> 3 then
    raise exception 'FAIL: reserved_qty not incremented to 3!';
  end if;

  begin
    perform public.reserve_preorder(v_batch, 3, 'Over limit');
    raise exception 'FAIL: over-capacity reservation allowed!';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform public.reserve_preorder(v_hidden_batch, 1, 'Hidden batch');
    raise exception 'FAIL: reserved hidden batch!';
  exception when invalid_parameter_value then null;
  end;

  -- Cancel twice -> reserved_qty goes 3 -> 0 (NEVER negative!).
  perform public.cancel_preorder(v_res.id);
  perform public.cancel_preorder(v_res.id);
  if (select reserved_qty from public.preorder_batches where id = v_batch) <> 0 then
    raise exception 'FAIL: double cancel corrupted reserved_qty!';
  end if;

  -- 3. Suspended buyer cannot reserve.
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
