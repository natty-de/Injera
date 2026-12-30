-- Phase 2: Stock-hoarding protection on public.place_order.
-- NOTE: New migration — do NOT modify older migrations. Review before applying to live DB.

alter table public.listings
  add column if not exists max_per_buyer integer not null default 50
    check (max_per_buyer between 1 and 100);

-- Re-declare place_order with identical signature and Phase 1 guarantees,
-- adding per-buyer active-hold caps so one buyer cannot hoard/lock all stock.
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
  v_pending_total integer;
  v_pending_for_seller integer;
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

  -- Serialize pending-order checks per buyer to prevent concurrent hoarding races.
  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  -- Global hoarding guard: max 10 pending orders per buyer across all sellers.
  select count(*) into v_pending_total
  from public.orders o
  where o.buyer_id = v_uid
    and o.status = 'pending';

  if v_pending_total >= 10 then
    raise exception 'You already have 10 pending orders. Wait for sellers to confirm or cancel one before placing another.' using errcode = '22023';
  end if;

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

  -- Per-seller hoarding guard: max 3 pending orders per buyer per seller.
  select count(*) into v_pending_for_seller
  from public.orders o
  where o.buyer_id = v_uid
    and o.seller_id = v_seller_id
    and o.status = 'pending';

  if v_pending_for_seller >= 3 then
    raise exception 'You already have 3 pending orders with this seller. Please wait for confirmation before ordering more.' using errcode = '22023';
  end if;

  -- Check active status, stock, fulfillment support, and per-buyer hoarding cap.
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
     or l.stock_qty < r.quantity
     or (l.fulfillment <> 'both' and l.fulfillment <> p_fulfillment)
     or (coalesce(h.held_qty, 0) + r.quantity) > l.max_per_buyer
  limit 1;

  if found then
    if v_bad_row.status <> 'active' then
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
