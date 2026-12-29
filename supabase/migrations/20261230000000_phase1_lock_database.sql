-- Phase 1: Lock the database against client-side tampering & fix profile RLS recursion.
-- Does NOT modify older migrations. Safe to run on the live Injera Supabase project.

-- ---------------------------------------------------------------------------
-- 1. Fix infinite recursion on public.profiles UPDATE policy
--    (Column-level GRANT UPDATE (full_name, updated_at) already prevents role edits.)
-- ---------------------------------------------------------------------------
drop policy if exists "Users can update own profile name" on public.profiles;
create policy "Users can update own profile name"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Explicitly lock down execute permissions on private trigger functions.
revoke execute on function private.handle_new_user() from public, anon;
revoke execute on function private.set_updated_at() from public, anon;
revoke execute on function private.fill_listing_seller_name() from public, anon;
revoke execute on function private.fill_demand_buyer_name() from public, anon;
revoke execute on function private.fill_offer_seller_name() from public, anon;
revoke execute on function private.fill_order_names() from public, anon;

-- ---------------------------------------------------------------------------
-- 2. Force server-derived seller_name / buyer_name on UPDATE as well as INSERT
-- ---------------------------------------------------------------------------
drop trigger if exists listings_fill_seller_name on public.listings;
create trigger listings_fill_seller_name
  before insert or update on public.listings
  for each row execute function private.fill_listing_seller_name();

drop trigger if exists demands_fill_buyer_name on public.demands;
create trigger demands_fill_buyer_name
  before insert or update on public.demands
  for each row execute function private.fill_demand_buyer_name();

drop trigger if exists demand_offers_fill_seller_name on public.demand_offers;
create trigger demand_offers_fill_seller_name
  before insert or update on public.demand_offers
  for each row execute function private.fill_offer_seller_name();

drop trigger if exists orders_fill_names on public.orders;
create trigger orders_fill_names
  before insert or update on public.orders
  for each row execute function private.fill_order_names();

-- ---------------------------------------------------------------------------
-- 3. Revoke direct writes on orders, order_items, and demand_offers updates;
--    tighten demand_offers INSERT policy.
-- ---------------------------------------------------------------------------
drop policy if exists "Buyers and admins can place orders" on public.orders;
drop policy if exists "Order parties can update orders" on public.orders;
revoke insert, update, delete on public.orders from anon, authenticated;
grant select on public.orders to authenticated;

drop policy if exists "Buyers can insert own order items" on public.order_items;
revoke insert, update, delete on public.order_items from anon, authenticated;
grant select on public.order_items to authenticated;

drop policy if exists "Parties can update demand offers" on public.demand_offers;
revoke update on public.demand_offers from anon, authenticated;

drop policy if exists "Sellers and admins can create offers" on public.demand_offers;
create policy "Sellers and admins can create offers"
  on public.demand_offers
  for insert
  to authenticated
  with check (
    (select auth.uid()) = seller_id
    and status = 'pending'::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = any (array['seller'::text, 'admin'::text])
    )
    and exists (
      select 1 from public.demands d
      where d.id = demand_offers.demand_id
        and d.status = 'open'::text
    )
  );

-- ---------------------------------------------------------------------------
-- 4. RPC: public.place_order
--    Accepts ONLY listing_id + quantity pairs. Computes total & prices from DB,
--    locks listings FOR UPDATE, checks stock/role/region/seller/fulfillment/address,
--    creates order + order_items as pending/pending, and subtracts stock atomically.
-- ---------------------------------------------------------------------------
create or replace function public.place_order(
  p_items jsonb,
  p_fulfillment text,
  p_delivery_address text default '',
  p_payment_method text default 'bank-transfer',
  p_note text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_address text;
  v_note text;
  v_req_count integer;
  v_found_count integer;
  v_seller_count integer;
  v_region_count integer;
  v_seller_id uuid;
  v_region text;
  v_total numeric(12, 2);
  v_order_id uuid;
  v_bad_row record;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_uid;

  if v_role is null or v_role not in ('buyer', 'admin') then
    raise exception 'Only buyers can place orders.' using errcode = '42501';
  end if;

  if p_fulfillment is null or p_fulfillment not in ('pickup', 'delivery') then
    raise exception 'Invalid fulfillment option.' using errcode = '22023';
  end if;

  if p_payment_method is null or p_payment_method not in ('bank-transfer', 'cash-on-pickup', 'card-demo') then
    raise exception 'Invalid payment method.' using errcode = '22023';
  end if;

  v_address := trim(coalesce(p_delivery_address, ''));
  v_note := trim(coalesce(p_note, ''));

  if char_length(v_address) > 300 then
    raise exception 'Delivery address must be 300 characters or fewer.' using errcode = '22023';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'Order note must be 500 characters or fewer.' using errcode = '22023';
  end if;
  if p_fulfillment = 'delivery' and char_length(v_address) = 0 then
    raise exception 'A delivery address is required for delivery orders.' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must include at least one item.' using errcode = '22023';
  end if;

  -- Validate every element strictly before touching rows (CASE guarantees evaluation order).
  for v_bad_row in
    select elem
    from jsonb_array_elements(p_items) as elem
    where case
      when jsonb_typeof(elem) <> 'object' then true
      when jsonb_typeof(elem -> 'listing_id') <> 'string' then true
      when jsonb_typeof(elem -> 'quantity') <> 'number' then true
      when (elem ->> 'listing_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then true
      when ((elem ->> 'quantity')::numeric) <> trunc((elem ->> 'quantity')::numeric) then true
      when ((elem ->> 'quantity')::numeric) <= 0 then true
      when ((elem ->> 'quantity')::numeric) > 10000 then true
      else false
    end
  loop
    raise exception 'Each order item must have a valid listing_id and a positive whole quantity.' using errcode = '22023';
  end loop;

  -- Lock requested listings in deterministic order to avoid deadlocks.
  perform l.id
  from public.listings l
  where l.id in (
    select (elem ->> 'listing_id')::uuid
    from jsonb_array_elements(p_items) as elem
  )
  order by l.id
  for update;

  with req as (
    select
      (elem ->> 'listing_id')::uuid as listing_id,
      sum((elem ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as elem
    group by (elem ->> 'listing_id')::uuid
  )
  select count(*) into v_req_count from req;

  with req as (
    select
      (elem ->> 'listing_id')::uuid as listing_id,
      sum((elem ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as elem
    group by (elem ->> 'listing_id')::uuid
  )
  select
    count(*),
    count(distinct l.seller_id),
    count(distinct l.region),
    min(l.seller_id::text)::uuid,
    min(l.region)
  into
    v_found_count,
    v_seller_count,
    v_region_count,
    v_seller_id,
    v_region
  from public.listings l
  join req r on r.listing_id = l.id;

  if v_found_count <> v_req_count then
    raise exception 'One or more items are no longer available.' using errcode = 'P0002';
  end if;

  if v_seller_count <> 1 then
    raise exception 'Each order can contain items from only one seller.' using errcode = '22023';
  end if;

  if v_region_count <> 1 then
    raise exception 'Each order can contain items from only one region.' using errcode = '22023';
  end if;

  if v_seller_id = v_uid then
    raise exception 'You cannot order your own listings.' using errcode = '42501';
  end if;

  -- Check active status, stock, and fulfillment support per locked listing.
  with req as (
    select
      (elem ->> 'listing_id')::uuid as listing_id,
      sum((elem ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as elem
    group by (elem ->> 'listing_id')::uuid
  )
  select l.title, l.status, l.stock_qty, l.fulfillment, r.quantity
  into v_bad_row
  from public.listings l
  join req r on r.listing_id = l.id
  where l.status <> 'active'
     or l.stock_qty < r.quantity
     or (l.fulfillment <> 'both' and l.fulfillment <> p_fulfillment)
  limit 1;

  if found then
    if v_bad_row.status <> 'active' then
      raise exception '"%" is no longer active for purchase.', v_bad_row.title using errcode = '22023';
    elsif v_bad_row.stock_qty < v_bad_row.quantity then
      raise exception 'Not enough stock for "%" (% left).', v_bad_row.title, v_bad_row.stock_qty using errcode = '22023';
    else
      raise exception '"%" does not support %.', v_bad_row.title, p_fulfillment using errcode = '22023';
    end if;
  end if;

  with req as (
    select
      (elem ->> 'listing_id')::uuid as listing_id,
      sum((elem ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as elem
    group by (elem ->> 'listing_id')::uuid
  )
  select sum(l.price * r.quantity)::numeric(12, 2)
  into v_total
  from public.listings l
  join req r on r.listing_id = l.id;

  insert into public.orders (
    buyer_id,
    seller_id,
    region,
    fulfillment,
    delivery_address,
    payment_method,
    payment_status,
    status,
    total,
    note
  )
  values (
    v_uid,
    v_seller_id,
    v_region,
    p_fulfillment,
    v_address,
    p_payment_method,
    'pending',
    'pending',
    v_total,
    v_note
  )
  returning id into v_order_id;

  with req as (
    select
      (elem ->> 'listing_id')::uuid as listing_id,
      sum((elem ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as elem
    group by (elem ->> 'listing_id')::uuid
  )
  insert into public.order_items (
    order_id,
    listing_id,
    title,
    unit,
    unit_price,
    quantity
  )
  select
    v_order_id,
    l.id,
    l.title,
    l.unit,
    l.price,
    r.quantity
  from public.listings l
  join req r on r.listing_id = l.id;

  with req as (
    select
      (elem ->> 'listing_id')::uuid as listing_id,
      sum((elem ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as elem
    group by (elem ->> 'listing_id')::uuid
  )
  update public.listings l
  set stock_qty = l.stock_qty - r.quantity
  from req r
  where l.id = r.listing_id;

  return v_order_id;
end;
$$;

revoke execute on function public.place_order(jsonb, text, text, text, text) from public, anon;
grant execute on function public.place_order(jsonb, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. RPC: public.update_order_status
--    Seller/admin: pending -> confirmed -> ready -> completed, or cancel while pending/confirmed.
--    Buyer: cancel while pending only. Only seller/admin can mark paid.
--    Cancelling returns stock to listings ONCE.
-- ---------------------------------------------------------------------------
create or replace function public.update_order_status(
  p_order_id uuid,
  p_status text,
  p_payment_status text default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_order public.orders;
  v_is_admin boolean;
  v_is_seller boolean;
  v_is_buyer boolean;
  v_next_payment text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_uid;

  if v_role is null then
    raise exception 'Profile not found.' using errcode = '42501';
  end if;

  if p_status is null or p_status not in ('pending', 'confirmed', 'ready', 'completed', 'cancelled') then
    raise exception 'Invalid order status.' using errcode = '22023';
  end if;

  if p_payment_status is not null and p_payment_status not in ('pending', 'paid', 'refunded') then
    raise exception 'Invalid payment status.' using errcode = '22023';
  end if;

  select * into v_order
  from public.orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;

  v_is_admin := (v_role = 'admin');
  v_is_seller := (v_order.seller_id = v_uid);
  v_is_buyer := (v_order.buyer_id = v_uid);

  if not (v_is_admin or v_is_seller or v_is_buyer) then
    raise exception 'You are not allowed to update this order.' using errcode = '42501';
  end if;

  v_next_payment := coalesce(p_payment_status, v_order.payment_status);

  -- Payment status rules: only seller (or admin) can change payment_status.
  if v_next_payment <> v_order.payment_status then
    if not (v_is_seller or v_is_admin) then
      raise exception 'Only the seller can update payment status.' using errcode = '42501';
    end if;
    if p_status = 'cancelled' and v_next_payment = 'paid' then
      raise exception 'Cannot mark a cancelled order as paid.' using errcode = '22023';
    end if;
  end if;

  -- Status transition rules.
  if p_status <> v_order.status then
    if v_order.status in ('completed', 'cancelled') then
      raise exception 'This order is already % and cannot be changed.', v_order.status using errcode = '22023';
    end if;

    if v_is_seller or v_is_admin then
      if not (
        (v_order.status = 'pending' and p_status in ('confirmed', 'cancelled'))
        or (v_order.status = 'confirmed' and p_status in ('ready', 'cancelled'))
        or (v_order.status = 'ready' and p_status = 'completed')
      ) then
        raise exception 'Invalid order transition from % to %.', v_order.status, p_status using errcode = '22023';
      end if;
    else
      -- Buyer-only allowed transition: cancel while pending.
      if not (v_order.status = 'pending' and p_status = 'cancelled') then
        raise exception 'Buyers can only cancel an order while it is pending.' using errcode = '42501';
      end if;
    end if;
  end if;

  -- Restore stock exactly once when transitioning into cancelled.
  if p_status = 'cancelled' and v_order.status <> 'cancelled' then
    update public.listings l
    set stock_qty = l.stock_qty + oi.quantity
    from (
      select listing_id, sum(quantity)::integer as quantity
      from public.order_items
      where order_id = v_order.id
        and listing_id is not null
      group by listing_id
    ) oi
    where l.id = oi.listing_id;
  end if;

  update public.orders
  set
    status = p_status,
    payment_status = v_next_payment
  where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;

revoke execute on function public.update_order_status(uuid, text, text) from public, anon;
grant execute on function public.update_order_status(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. RPCs: public.accept_offer & public.decline_offer
--    Only the demand's owner (or admin), only when demand is open & offer is pending.
--    accept_offer accepts one, declines all others, and marks demand fulfilled atomically.
-- ---------------------------------------------------------------------------
create or replace function public.accept_offer(p_offer_id uuid)
returns public.demand_offers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_demand_id uuid;
  v_demand public.demands;
  v_offer public.demand_offers;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_uid;

  if v_role is null then
    raise exception 'Profile not found.' using errcode = '42501';
  end if;

  select o.demand_id into v_demand_id
  from public.demand_offers o
  where o.id = p_offer_id;

  if v_demand_id is null then
    raise exception 'Offer not found.' using errcode = 'P0002';
  end if;

  -- Lock demand first, then offers, to avoid deadlocks.
  select * into v_demand
  from public.demands d
  where d.id = v_demand_id
  for update;

  if v_demand.buyer_id <> v_uid and v_role <> 'admin' then
    raise exception 'Only the demand owner can accept offers.' using errcode = '42501';
  end if;

  if v_demand.status <> 'open' then
    raise exception 'This demand is no longer open.' using errcode = '22023';
  end if;

  perform 1
  from public.demand_offers o
  where o.demand_id = v_demand_id
  order by o.id
  for update;

  select * into v_offer
  from public.demand_offers o
  where o.id = p_offer_id;

  if v_offer.status <> 'pending' then
    raise exception 'This offer is no longer pending.' using errcode = '22023';
  end if;

  update public.demand_offers
  set status = 'declined'
  where demand_id = v_demand_id
    and id <> p_offer_id
    and status = 'pending';

  update public.demand_offers
  set status = 'accepted'
  where id = p_offer_id
  returning * into v_offer;

  update public.demands
  set status = 'fulfilled'
  where id = v_demand_id;

  return v_offer;
end;
$$;

revoke execute on function public.accept_offer(uuid) from public, anon;
grant execute on function public.accept_offer(uuid) to authenticated;

create or replace function public.decline_offer(p_offer_id uuid)
returns public.demand_offers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_demand_id uuid;
  v_demand public.demands;
  v_offer public.demand_offers;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_uid;

  if v_role is null then
    raise exception 'Profile not found.' using errcode = '42501';
  end if;

  select o.demand_id into v_demand_id
  from public.demand_offers o
  where o.id = p_offer_id;

  if v_demand_id is null then
    raise exception 'Offer not found.' using errcode = 'P0002';
  end if;

  select * into v_demand
  from public.demands d
  where d.id = v_demand_id
  for update;

  if v_demand.buyer_id <> v_uid and v_role <> 'admin' then
    raise exception 'Only the demand owner can decline offers.' using errcode = '42501';
  end if;

  if v_demand.status <> 'open' then
    raise exception 'This demand is no longer open.' using errcode = '22023';
  end if;

  select * into v_offer
  from public.demand_offers o
  where o.id = p_offer_id
  for update;

  if v_offer.status <> 'pending' then
    raise exception 'This offer is no longer pending.' using errcode = '22023';
  end if;

  update public.demand_offers
  set status = 'declined'
  where id = p_offer_id
  returning * into v_offer;

  return v_offer;
end;
$$;

revoke execute on function public.decline_offer(uuid) from public, anon;
grant execute on function public.decline_offer(uuid) to authenticated;
