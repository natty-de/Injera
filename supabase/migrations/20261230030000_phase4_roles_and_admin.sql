-- Phase 4: Role dashboards, seller verification, user suspension, moderation,
-- saved items, followed shops, seller applications, reports, and admin audit log.
--
-- IMPORTANT: DO NOT APPLY until reviewed and approved.
-- Requires Phase 1, Phase 2, and Phase 3 migrations to already be applied.

-- ---------------------------------------------------------------------------
-- 1. Columns on existing tables (strictly NOT writable by the owning user)
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspended_reason text not null default '' check (char_length(suspended_reason) <= 300),
  add column if not exists suspended_at timestamptz;

revoke update on public.profiles from anon, authenticated;
grant update (full_name, city, region, contact_app, contact_handle, updated_at)
  on public.profiles to authenticated;

alter table public.shops
  add column if not exists is_verified boolean not null default false,
  add column if not exists verified_at timestamptz;

revoke insert, update on public.shops from anon, authenticated;
grant insert (
  owner_id, shop_name, tagline, description, region, city, neighborhood,
  opening_hours, pickup_note, delivery_note, contact_app, contact_handle
) on public.shops to authenticated;
grant update (
  shop_name, tagline, description, region, city, neighborhood,
  opening_hours, pickup_note, delivery_note, contact_app, contact_handle, updated_at
) on public.shops to authenticated;

alter table public.listings
  add column if not exists is_hidden boolean not null default false,
  add column if not exists hidden_reason text not null default '' check (char_length(hidden_reason) <= 300);

revoke insert, update on public.listings from anon, authenticated;
grant insert (
  seller_id, title, description, category, region, city, neighborhood, price, unit,
  stock_qty, max_per_buyer, sku, origin, ingredients, freshness_note, fulfillment,
  schedule, contact_app, contact_handle, image_url, status
) on public.listings to authenticated;
grant update (
  title, description, category, region, city, neighborhood, price, unit,
  stock_qty, max_per_buyer, sku, origin, ingredients, freshness_note, fulfillment,
  schedule, contact_app, contact_handle, image_url, status, updated_at
) on public.listings to authenticated;

alter table public.demands
  add column if not exists is_hidden boolean not null default false,
  add column if not exists hidden_reason text not null default '' check (char_length(hidden_reason) <= 300);

revoke insert, update on public.demands from anon, authenticated;
grant insert (
  buyer_id, title, description, category, region, city, quantity_note,
  budget, needed_by, fulfillment, status
) on public.demands to authenticated;
grant update (
  title, description, category, region, city, quantity_note,
  budget, needed_by, fulfillment, status, updated_at
) on public.demands to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Private security helpers
-- ---------------------------------------------------------------------------
create or replace function private.is_active_user(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_uid
      and p.is_suspended = false
  );
$$;

-- Every new sign-up (email or Google) starts as buyer.
-- Existing sellers and admins keep their current role.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      split_part(coalesce(new.email, 'member'), '@', 1)
    ),
    'buyer'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon;

-- Allow RLS policies on public tables to evaluate private.is_active_user() for anon & authenticated.
-- Note: `private` schema is NOT exposed via PostgREST RPC.
grant usage on schema private to anon, authenticated;
revoke execute on function private.is_active_user(uuid) from public;
grant execute on function private.is_active_user(uuid) to anon, authenticated;

create or replace function private.require_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_suspended boolean;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select p.role, p.is_suspended into v_role, v_suspended
  from public.profiles p
  where p.id = v_uid;

  if v_role is distinct from 'admin' or coalesce(v_suspended, true) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return v_uid;
end;
$$;

revoke execute on function private.require_admin() from public, anon;

-- ---------------------------------------------------------------------------
-- 3. Update RLS policies to enforce suspension and moderation hiding
-- ---------------------------------------------------------------------------
drop policy if exists "Anyone can view active listings" on public.listings;
create policy "Anyone can view active listings"
  on public.listings for select
  to anon, authenticated
  using (
    status = 'active'
    and is_hidden = false
    and private.is_active_user(seller_id)
  );

drop policy if exists "Sellers can delete own listings" on public.listings;
create policy "Sellers can delete own listings"
  on public.listings for delete
  to authenticated
  using (
    (select auth.uid()) = seller_id
    and is_hidden = false
    and private.is_active_user((select auth.uid()))
  );

drop policy if exists "Sellers and admins can create own listings" on public.listings;
create policy "Sellers and admins can create own listings"
  on public.listings for insert
  to authenticated
  with check (
    (select auth.uid()) = seller_id
    and private.is_active_user((select auth.uid()))
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('seller', 'admin')
    )
  );

drop policy if exists "Sellers can update own listings" on public.listings;
create policy "Sellers can update own listings"
  on public.listings for update
  to authenticated
  using ((select auth.uid()) = seller_id and private.is_active_user((select auth.uid())))
  with check ((select auth.uid()) = seller_id and private.is_active_user((select auth.uid())));

drop policy if exists "Sellers and admins can create own shop" on public.shops;
create policy "Sellers and admins can create own shop"
  on public.shops for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and private.is_active_user((select auth.uid()))
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('seller', 'admin')
    )
  );

drop policy if exists "Anyone can view shops" on public.shops;
drop policy if exists "Anyone can view active shops" on public.shops;
create policy "Anyone can view active shops"
  on public.shops for select
  to anon, authenticated
  using (
    private.is_active_user(owner_id)
    or (select auth.uid()) = owner_id
  );

drop policy if exists "Admins can view all shops" on public.shops;
create policy "Admins can view all shops"
  on public.shops for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "Owners can update own shop" on public.shops;
create policy "Owners can update own shop"
  on public.shops for update
  to authenticated
  using ((select auth.uid()) = owner_id and private.is_active_user((select auth.uid())))
  with check ((select auth.uid()) = owner_id and private.is_active_user((select auth.uid())));

drop policy if exists "Authenticated users can view open demands" on public.demands;
create policy "Authenticated users can view open demands"
  on public.demands for select
  to authenticated
  using (
    (status = 'open' and is_hidden = false)
    or (select auth.uid()) = buyer_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "Buyers and admins can create own demands" on public.demands;
create policy "Buyers and admins can create own demands"
  on public.demands for insert
  to authenticated
  with check (
    (select auth.uid()) = buyer_id
    and private.is_active_user((select auth.uid()))
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('buyer', 'admin')
    )
  );

drop policy if exists "Owners can update own demands" on public.demands;
create policy "Owners can update own demands"
  on public.demands for update
  to authenticated
  using ((select auth.uid()) = buyer_id and private.is_active_user((select auth.uid())))
  with check ((select auth.uid()) = buyer_id and private.is_active_user((select auth.uid())));

drop policy if exists "Owners can delete own demands" on public.demands;
create policy "Owners can delete own demands"
  on public.demands for delete
  to authenticated
  using (
    (select auth.uid()) = buyer_id
    and is_hidden = false
    and private.is_active_user((select auth.uid()))
  );

drop policy if exists "Parties can view demand offers" on public.demand_offers;
create policy "Parties can view demand offers"
  on public.demand_offers for select
  to authenticated
  using (
    (select auth.uid()) = seller_id
    or (
      private.is_active_user(seller_id)
      and exists (
        select 1 from public.demands d
        where d.id = demand_offers.demand_id
          and d.buyer_id = (select auth.uid())
      )
    )
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "Sellers can withdraw own offers" on public.demand_offers;
create policy "Sellers can withdraw own offers"
  on public.demand_offers for delete
  to authenticated
  using (
    ((select auth.uid()) = seller_id and private.is_active_user((select auth.uid())))
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "Sellers and admins can create offers" on public.demand_offers;
create policy "Sellers and admins can create offers"
  on public.demand_offers for insert
  to authenticated
  with check (
    (select auth.uid()) = seller_id
    and status = 'pending'::text
    and private.is_active_user((select auth.uid()))
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('seller', 'admin')
    )
    and exists (
      select 1 from public.demands d
      where d.id = demand_offers.demand_id
        and d.status = 'open'::text
        and d.is_hidden = false
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Enforce suspension inside existing SECURITY DEFINER RPCs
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
  v_suspended boolean;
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
  v_pending_total integer;
  v_pending_for_seller integer;
  v_bad_row record;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select p.role, p.is_suspended into v_role, v_suspended
  from public.profiles p
  where p.id = v_uid;

  if v_role is null or v_role not in ('buyer', 'admin') then
    raise exception 'Only buyers can place orders.' using errcode = '42501';
  end if;

  if coalesce(v_suspended, true) then
    raise exception 'Your account is suspended and cannot place orders.' using errcode = '42501';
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

  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  select count(*) into v_pending_total
  from public.orders o
  where o.buyer_id = v_uid
    and o.status = 'pending';

  if v_pending_total >= 10 then
    raise exception 'You already have 10 pending orders. Wait for sellers to confirm or cancel one before placing another.' using errcode = '22023';
  end if;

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

  if not private.is_active_user(v_seller_id) then
    raise exception 'This seller is currently unavailable.' using errcode = '42501';
  end if;

  select count(*) into v_pending_for_seller
  from public.orders o
  where o.buyer_id = v_uid
    and o.seller_id = v_seller_id
    and o.status = 'pending';

  if v_pending_for_seller >= 3 then
    raise exception 'You already have 3 pending orders with this seller. Please wait for confirmation before ordering more.' using errcode = '22023';
  end if;

  with req as (
    select
      (elem ->> 'listing_id')::uuid as listing_id,
      sum((elem ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as elem
    group by (elem ->> 'listing_id')::uuid
  ),
  held as (
    select
      oi.listing_id,
      coalesce(sum(oi.quantity), 0)::integer as held_qty
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where o.buyer_id = v_uid
      and o.status in ('pending', 'confirmed')
      and oi.listing_id in (select listing_id from req)
    group by oi.listing_id
  )
  select
    l.title,
    l.status,
    l.is_hidden,
    l.stock_qty,
    l.fulfillment,
    l.max_per_buyer,
    r.quantity,
    coalesce(h.held_qty, 0) as held_qty
  into v_bad_row
  from public.listings l
  join req r on r.listing_id = l.id
  left join held h on h.listing_id = l.id
  where l.status <> 'active'
     or l.is_hidden = true
     or l.stock_qty < r.quantity
     or (l.fulfillment <> 'both' and l.fulfillment <> p_fulfillment)
     or (coalesce(h.held_qty, 0) + r.quantity) > l.max_per_buyer
  limit 1;

  if found then
    if v_bad_row.status <> 'active' or v_bad_row.is_hidden then
      raise exception '"%" is no longer active for purchase.', v_bad_row.title using errcode = '22023';
    elsif v_bad_row.stock_qty < v_bad_row.quantity then
      raise exception 'Not enough stock for "%" (% left).', v_bad_row.title, v_bad_row.stock_qty using errcode = '22023';
    elsif (v_bad_row.held_qty + v_bad_row.quantity) > v_bad_row.max_per_buyer then
      raise exception 'Order limit reached for "%": max % per buyer across active orders (% already reserved).', v_bad_row.title, v_bad_row.max_per_buyer, v_bad_row.held_qty using errcode = '22023';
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
    buyer_id, seller_id, region, fulfillment, delivery_address,
    payment_method, payment_status, status, total, note
  )
  values (
    v_uid, v_seller_id, v_region, p_fulfillment, v_address,
    p_payment_method, 'pending', 'pending', v_total, v_note
  )
  returning id into v_order_id;

  with req as (
    select
      (elem ->> 'listing_id')::uuid as listing_id,
      sum((elem ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as elem
    group by (elem ->> 'listing_id')::uuid
  )
  insert into public.order_items (order_id, listing_id, title, unit, unit_price, quantity)
  select v_order_id, l.id, l.title, l.unit, l.price, r.quantity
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
  v_suspended boolean;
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

  select p.role, p.is_suspended into v_role, v_suspended
  from public.profiles p
  where p.id = v_uid;

  if v_role is null then
    raise exception 'Profile not found.' using errcode = '42501';
  end if;

  if coalesce(v_suspended, true) and v_role <> 'admin' then
    raise exception 'Your account is suspended.' using errcode = '42501';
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

  if v_next_payment <> v_order.payment_status then
    if not (v_is_seller or v_is_admin) then
      raise exception 'Only the seller can update payment status.' using errcode = '42501';
    end if;
    if p_status = 'cancelled' and v_next_payment = 'paid' then
      raise exception 'Cannot mark a cancelled order as paid.' using errcode = '22023';
    end if;
  end if;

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
      if not (v_order.status = 'pending' and p_status = 'cancelled') then
        raise exception 'Buyers can only cancel an order while it is pending.' using errcode = '42501';
      end if;
    end if;
  end if;

  if p_status = 'cancelled' and v_order.status <> 'cancelled' then
    update public.listings l
    set stock_qty = l.stock_qty + oi.quantity
    from (
      select listing_id, sum(quantity)::integer as quantity
      from public.order_items
      where order_id = v_order.id and listing_id is not null
      group by listing_id
    ) oi
    where l.id = oi.listing_id;
  end if;

  update public.orders
  set status = p_status, payment_status = v_next_payment
  where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;

revoke execute on function public.update_order_status(uuid, text, text) from public, anon;
grant execute on function public.update_order_status(uuid, text, text) to authenticated;

create or replace function public.accept_offer(p_offer_id uuid)
returns public.demand_offers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_suspended boolean;
  v_demand_id uuid;
  v_demand public.demands;
  v_offer public.demand_offers;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select p.role, p.is_suspended into v_role, v_suspended
  from public.profiles p
  where p.id = v_uid;

  if v_role is null or coalesce(v_suspended, true) then
    raise exception 'Your account is suspended.' using errcode = '42501';
  end if;

  select o.demand_id into v_demand_id from public.demand_offers o where o.id = p_offer_id;
  if v_demand_id is null then
    raise exception 'Offer not found.' using errcode = 'P0002';
  end if;

  select * into v_demand from public.demands d where d.id = v_demand_id for update;
  if v_demand.buyer_id <> v_uid and v_role <> 'admin' then
    raise exception 'Only the demand owner can accept offers.' using errcode = '42501';
  end if;
  if v_demand.status <> 'open' then
    raise exception 'This demand is no longer open.' using errcode = '22023';
  end if;
  if v_demand.is_hidden then
    raise exception 'This demand has been hidden by moderation.' using errcode = '22023';
  end if;

  perform 1 from public.demand_offers o where o.demand_id = v_demand_id order by o.id for update;
  select * into v_offer from public.demand_offers o where o.id = p_offer_id;
  if v_offer.status <> 'pending' then
    raise exception 'This offer is no longer pending.' using errcode = '22023';
  end if;
  if not private.is_active_user(v_offer.seller_id) then
    raise exception 'This seller is currently unavailable.' using errcode = '42501';
  end if;

  update public.demand_offers set status = 'declined'
  where demand_id = v_demand_id and id <> p_offer_id and status = 'pending';

  update public.demand_offers set status = 'accepted'
  where id = p_offer_id returning * into v_offer;

  update public.demands set status = 'fulfilled' where id = v_demand_id;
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
  v_suspended boolean;
  v_demand_id uuid;
  v_demand public.demands;
  v_offer public.demand_offers;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select p.role, p.is_suspended into v_role, v_suspended
  from public.profiles p
  where p.id = v_uid;

  if v_role is null or coalesce(v_suspended, true) then
    raise exception 'Your account is suspended.' using errcode = '42501';
  end if;

  select o.demand_id into v_demand_id from public.demand_offers o where o.id = p_offer_id;
  if v_demand_id is null then
    raise exception 'Offer not found.' using errcode = 'P0002';
  end if;

  select * into v_demand from public.demands d where d.id = v_demand_id for update;
  if v_demand.buyer_id <> v_uid and v_role <> 'admin' then
    raise exception 'Only the demand owner can decline offers.' using errcode = '42501';
  end if;
  if v_demand.status <> 'open' then
    raise exception 'This demand is no longer open.' using errcode = '22023';
  end if;
  if v_demand.is_hidden then
    raise exception 'This demand has been hidden by moderation.' using errcode = '22023';
  end if;

  select * into v_offer from public.demand_offers o where o.id = p_offer_id for update;
  if v_offer.status <> 'pending' then
    raise exception 'This offer is no longer pending.' using errcode = '22023';
  end if;

  update public.demand_offers set status = 'declined'
  where id = p_offer_id returning * into v_offer;
  return v_offer;
end;
$$;

revoke execute on function public.decline_offer(uuid) from public, anon;
grant execute on function public.decline_offer(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. New Phase 4 tables
-- ---------------------------------------------------------------------------
create table if not exists public.saved_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

alter table public.saved_items enable row level security;
revoke all on public.saved_items from anon, authenticated;
grant select, insert, delete on public.saved_items to authenticated;

drop policy if exists "Users manage own saved items" on public.saved_items;
create policy "Users view own saved items"
  on public.saved_items for select
  to authenticated
  using ((select auth.uid()) = user_id);
create policy "Active users save own items"
  on public.saved_items for insert
  to authenticated
  with check ((select auth.uid()) = user_id and private.is_active_user((select auth.uid())));
create policy "Active users remove own saved items"
  on public.saved_items for delete
  to authenticated
  using ((select auth.uid()) = user_id and private.is_active_user((select auth.uid())));

create table if not exists public.followed_shops (
  user_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, seller_id)
);

alter table public.followed_shops enable row level security;
revoke all on public.followed_shops from anon, authenticated;
grant select, insert, delete on public.followed_shops to authenticated;

drop policy if exists "Users manage own followed shops" on public.followed_shops;
create policy "Users view own followed shops"
  on public.followed_shops for select
  to authenticated
  using ((select auth.uid()) = user_id);
create policy "Active users follow shops"
  on public.followed_shops for insert
  to authenticated
  with check ((select auth.uid()) = user_id and private.is_active_user((select auth.uid())));
create policy "Active users unfollow shops"
  on public.followed_shops for delete
  to authenticated
  using ((select auth.uid()) = user_id and private.is_active_user((select auth.uid())));

create table if not exists public.seller_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  shop_name text not null check (char_length(trim(shop_name)) between 2 and 100),
  region text not null check (region in ('UK', 'KR')),
  city text not null check (char_length(trim(city)) between 2 and 80),
  contact_app text not null check (contact_app in ('WhatsApp', 'Telegram', 'KakaoTalk')),
  contact_handle text not null default '' check (char_length(contact_handle) <= 100),
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text not null default '' check (char_length(admin_note) <= 500),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists seller_applications_user_idx on public.seller_applications (user_id, created_at desc);
create index if not exists seller_applications_status_idx on public.seller_applications (status, created_at desc);

alter table public.seller_applications enable row level security;
revoke all on public.seller_applications from anon, authenticated;
grant select on public.seller_applications to authenticated;
grant insert (user_id, shop_name, region, city, contact_app, contact_handle, note)
  on public.seller_applications to authenticated;

create trigger seller_applications_set_updated_at
  before update on public.seller_applications
  for each row execute function private.set_updated_at();

create policy "Users view own applications and admins view all"
  on public.seller_applications for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy "Active buyers can apply to become sellers"
  on public.seller_applications for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'pending'
    and private.is_active_user((select auth.uid()))
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'buyer'
    )
  );

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('listing', 'demand', 'shop')),
  target_id uuid not null,
  reason text not null check (char_length(trim(reason)) between 3 and 500),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  admin_note text not null default '' check (char_length(admin_note) <= 500),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists reports_status_idx on public.reports (status, created_at desc);

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
grant insert (reporter_id, target_type, target_id, reason)
  on public.reports to authenticated;

create policy "Users view own reports and admins view all"
  on public.reports for select
  to authenticated
  using (
    (select auth.uid()) = reporter_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy "Active users can submit reports"
  on public.reports for insert
  to authenticated
  with check (
    (select auth.uid()) = reporter_id
    and status = 'open'
    and private.is_active_user((select auth.uid()))
  );

create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles (id) on delete cascade,
  action text not null,
  target_type text not null,
  target_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);

alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;

create policy "Only admins can read audit log"
  on public.admin_audit_log for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- ---------------------------------------------------------------------------
-- 6. Admin RPCs (every mutation writes to public.admin_audit_log)
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_dashboard_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'buyers', (select count(*) from public.profiles where role = 'buyer'),
    'sellers', (select count(*) from public.profiles where role = 'seller'),
    'suspended_users', (select count(*) from public.profiles where is_suspended = true),
    'active_listings', (select count(*) from public.listings where status = 'active' and is_hidden = false),
    'hidden_listings', (select count(*) from public.listings where is_hidden = true),
    'orders', (select count(*) from public.orders),
    'pending_orders', (select count(*) from public.orders where status = 'pending'),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'pending_applications', (select count(*) from public.seller_applications where status = 'pending')
  );
end;
$$;

revoke execute on function public.admin_get_dashboard_counts() from public, anon;
grant execute on function public.admin_get_dashboard_counts() to authenticated;

create or replace function public.admin_list_users(p_search text default '')
returns table (
  id uuid,
  full_name text,
  role text,
  region text,
  city text,
  is_suspended boolean,
  suspended_reason text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := '%' || trim(coalesce(p_search, '')) || '%';
begin
  perform private.require_admin();
  return query
  select
    p.id,
    p.full_name,
    p.role,
    p.region,
    p.city,
    p.is_suspended,
    p.suspended_reason,
    p.created_at
  from public.profiles p
  where v_q = '%%'
     or p.full_name ilike v_q
     or p.city ilike v_q
     or p.role ilike v_q
  order by p.created_at desc
  limit 200;
end;
$$;

revoke execute on function public.admin_list_users(text) from public, anon;
grant execute on function public.admin_list_users(text) to authenticated;

create or replace function public.admin_set_user_suspended(
  p_user_id uuid,
  p_suspended boolean,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  v_admin_id := private.require_admin();
  if p_user_id = v_admin_id and p_suspended then
    raise exception 'Admins cannot suspend themselves.' using errcode = '22023';
  end if;

  update public.profiles
  set
    is_suspended = p_suspended,
    suspended_reason = case when p_suspended then left(v_reason, 300) else '' end,
    suspended_at = case when p_suspended then now() else null end
  where id = p_user_id;

  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_log (admin_id, action, target_type, target_id, details)
  values (
    v_admin_id,
    case when p_suspended then 'suspend_user' else 'unsuspend_user' end,
    'profile',
    p_user_id::text,
    jsonb_build_object('reason', left(v_reason, 300))
  );
end;
$$;

revoke execute on function public.admin_set_user_suspended(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_user_suspended(uuid, boolean, text) to authenticated;

create or replace function public.admin_decide_seller_application(
  p_application_id uuid,
  p_decision text,
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_app public.seller_applications;
  v_note text := left(trim(coalesce(p_note, '')), 500);
begin
  v_admin_id := private.require_admin();
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.' using errcode = '22023';
  end if;

  select * into v_app
  from public.seller_applications
  where id = p_application_id
  for update;

  if not found then
    raise exception 'Application not found.' using errcode = 'P0002';
  end if;
  if v_app.status <> 'pending' then
    raise exception 'Application has already been reviewed.' using errcode = '22023';
  end if;

  update public.seller_applications
  set
    status = p_decision,
    admin_note = v_note,
    reviewed_by = v_admin_id,
    reviewed_at = now()
  where id = p_application_id;

  if p_decision = 'approved' then
    update public.profiles
    set role = 'seller'
    where id = v_app.user_id
      and role = 'buyer';

    insert into public.shops (
      owner_id, shop_name, region, city, contact_app, contact_handle
    )
    values (
      v_app.user_id, v_app.shop_name, v_app.region, v_app.city, v_app.contact_app, v_app.contact_handle
    )
    on conflict (owner_id) do nothing;
  end if;

  insert into public.admin_audit_log (admin_id, action, target_type, target_id, details)
  values (
    v_admin_id,
    case when p_decision = 'approved' then 'approve_seller' else 'reject_seller' end,
    'seller_application',
    p_application_id::text,
    jsonb_build_object('applicant_id', v_app.user_id, 'shop_name', v_app.shop_name, 'note', v_note)
  );
end;
$$;

revoke execute on function public.admin_decide_seller_application(uuid, text, text) from public, anon;
grant execute on function public.admin_decide_seller_application(uuid, text, text) to authenticated;

create or replace function public.admin_set_shop_verified(
  p_owner_id uuid,
  p_verified boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
begin
  v_admin_id := private.require_admin();

  update public.shops
  set
    is_verified = p_verified,
    verified_at = case when p_verified then now() else null end
  where owner_id = p_owner_id;

  if not found then
    raise exception 'Shop not found.' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_log (admin_id, action, target_type, target_id, details)
  values (
    v_admin_id,
    case when p_verified then 'verify_shop' else 'unverify_shop' end,
    'shop',
    p_owner_id::text,
    jsonb_build_object('is_verified', p_verified)
  );
end;
$$;

revoke execute on function public.admin_set_shop_verified(uuid, boolean) from public, anon;
grant execute on function public.admin_set_shop_verified(uuid, boolean) to authenticated;

create or replace function public.admin_set_listing_hidden(
  p_listing_id uuid,
  p_hidden boolean,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_reason text := left(trim(coalesce(p_reason, '')), 300);
begin
  v_admin_id := private.require_admin();

  update public.listings
  set
    is_hidden = p_hidden,
    hidden_reason = case when p_hidden then v_reason else '' end
  where id = p_listing_id;

  if not found then
    raise exception 'Listing not found.' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_log (admin_id, action, target_type, target_id, details)
  values (
    v_admin_id,
    case when p_hidden then 'hide_listing' else 'restore_listing' end,
    'listing',
    p_listing_id::text,
    jsonb_build_object('reason', v_reason)
  );
end;
$$;

revoke execute on function public.admin_set_listing_hidden(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_listing_hidden(uuid, boolean, text) to authenticated;

create or replace function public.admin_set_demand_hidden(
  p_demand_id uuid,
  p_hidden boolean,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_reason text := left(trim(coalesce(p_reason, '')), 300);
begin
  v_admin_id := private.require_admin();

  update public.demands
  set
    is_hidden = p_hidden,
    hidden_reason = case when p_hidden then v_reason else '' end
  where id = p_demand_id;

  if not found then
    raise exception 'Demand not found.' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_log (admin_id, action, target_type, target_id, details)
  values (
    v_admin_id,
    case when p_hidden then 'hide_demand' else 'restore_demand' end,
    'demand',
    p_demand_id::text,
    jsonb_build_object('reason', v_reason)
  );
end;
$$;

revoke execute on function public.admin_set_demand_hidden(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_demand_hidden(uuid, boolean, text) to authenticated;

create or replace function public.admin_resolve_report(
  p_report_id uuid,
  p_status text,
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_note text := left(trim(coalesce(p_note, '')), 500);
begin
  v_admin_id := private.require_admin();
  if p_status not in ('resolved', 'dismissed') then
    raise exception 'Status must be resolved or dismissed.' using errcode = '22023';
  end if;

  update public.reports
  set
    status = p_status,
    admin_note = v_note,
    resolved_by = v_admin_id,
    resolved_at = now()
  where id = p_report_id;

  if not found then
    raise exception 'Report not found.' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_log (admin_id, action, target_type, target_id, details)
  values (
    v_admin_id,
    case when p_status = 'resolved' then 'resolve_report' else 'dismiss_report' end,
    'report',
    p_report_id::text,
    jsonb_build_object('note', v_note)
  );
end;
$$;

revoke execute on function public.admin_resolve_report(uuid, text, text) from public, anon;
grant execute on function public.admin_resolve_report(uuid, text, text) to authenticated;
