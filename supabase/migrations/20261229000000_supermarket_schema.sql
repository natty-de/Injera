-- Supermarket expansion: detailed listings, seller shops, buyer demands, seller offers, orders & order_items.
-- Synced with the live Supabase database (project wxbobigbsckfipukggfe).

alter table public.listings
  add column if not exists stock_qty integer not null default 10 check (stock_qty >= 0),
  add column if not exists sku text not null default '' check (char_length(sku) <= 40),
  add column if not exists origin text not null default '' check (char_length(origin) <= 80),
  add column if not exists ingredients text not null default '' check (char_length(ingredients) <= 500),
  add column if not exists freshness_note text not null default '' check (char_length(freshness_note) <= 160);

-- ---------------------------------------------------------------------------
-- public.shops
-- ---------------------------------------------------------------------------
create table if not exists public.shops (
  owner_id uuid primary key references public.profiles (id) on delete cascade,
  shop_name text not null check (char_length(trim(shop_name)) between 2 and 100),
  tagline text not null default '' check (char_length(tagline) <= 160),
  description text not null default '' check (char_length(description) <= 1200),
  region text not null default 'UK' check (region in ('UK', 'KR')),
  city text not null default '' check (char_length(city) <= 80),
  neighborhood text not null default '' check (char_length(neighborhood) <= 80),
  opening_hours text not null default '' check (char_length(opening_hours) <= 120),
  pickup_note text not null default '' check (char_length(pickup_note) <= 240),
  delivery_note text not null default '' check (char_length(delivery_note) <= 240),
  contact_app text not null default 'WhatsApp' check (contact_app in ('WhatsApp', 'Telegram', 'KakaoTalk')),
  contact_handle text not null default '' check (char_length(contact_handle) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.shops enable row level security;
revoke all on public.shops from anon, authenticated;
grant select on public.shops to anon, authenticated;
grant insert, update, delete on public.shops to authenticated;

create policy "Anyone can view shops"
  on public.shops for select
  to anon, authenticated
  using (true);

create policy "Sellers and admins can create own shop"
  on public.shops for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = any (array['seller'::text, 'admin'::text])
    )
  );

create policy "Owners can update own shop"
  on public.shops for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Admins can update any shop"
  on public.shops for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  );

create trigger shops_set_updated_at
  before update on public.shops
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- public.demands
-- ---------------------------------------------------------------------------
create table if not exists public.demands (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  buyer_name text not null default '',
  title text not null check (char_length(trim(title)) between 2 and 120),
  description text not null default '' check (char_length(description) <= 1500),
  category text not null check (category in ('food-spices', 'traditional-goods', 'mix')),
  region text not null check (region in ('UK', 'KR')),
  city text not null check (char_length(trim(city)) between 2 and 80),
  quantity_note text not null default '1' check (char_length(quantity_note) <= 60),
  budget numeric(12, 2) check (budget is null or budget > 0),
  needed_by text not null default '' check (char_length(needed_by) <= 60),
  fulfillment text not null default 'both' check (fulfillment in ('pickup', 'delivery', 'both')),
  status text not null default 'open' check (status in ('open', 'fulfilled', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.demands enable row level security;
revoke all on public.demands from anon, authenticated;
grant select, insert, update, delete on public.demands to authenticated;

create or replace function private.fill_demand_buyer_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare found_name text;
begin
  select p.full_name into found_name from public.profiles p where p.id = new.buyer_id;
  new.buyer_name := coalesce(nullif(trim(found_name), ''), 'Buyer');
  return new;
end;
$$;

create trigger demands_fill_buyer_name
  before insert on public.demands
  for each row execute function private.fill_demand_buyer_name();

create trigger demands_set_updated_at
  before update on public.demands
  for each row execute function private.set_updated_at();

create policy "Authenticated users can view open demands"
  on public.demands for select
  to authenticated
  using (
    status = 'open'::text
    or (select auth.uid()) = buyer_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  );

create policy "Buyers and admins can create own demands"
  on public.demands for insert
  to authenticated
  with check (
    (select auth.uid()) = buyer_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = any (array['buyer'::text, 'admin'::text])
    )
  );

create policy "Owners can update own demands"
  on public.demands for update
  to authenticated
  using ((select auth.uid()) = buyer_id)
  with check ((select auth.uid()) = buyer_id);

create policy "Admins can update any demand"
  on public.demands for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  );

create policy "Owners can delete own demands"
  on public.demands for delete
  to authenticated
  using ((select auth.uid()) = buyer_id);

create policy "Admins can delete any demand"
  on public.demands for delete
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  );

-- ---------------------------------------------------------------------------
-- public.demand_offers
-- ---------------------------------------------------------------------------
create table if not exists public.demand_offers (
  id uuid primary key default gen_random_uuid(),
  demand_id uuid not null references public.demands (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  seller_name text not null default '',
  price numeric(12, 2) not null check (price > 0),
  region text not null check (region in ('UK', 'KR')),
  message text not null default '' check (char_length(message) <= 1000),
  ready_note text not null default '' check (char_length(ready_note) <= 120),
  contact_app text not null default 'WhatsApp' check (contact_app in ('WhatsApp', 'Telegram', 'KakaoTalk')),
  contact_handle text not null default '' check (char_length(contact_handle) <= 100),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.demand_offers enable row level security;
revoke all on public.demand_offers from anon, authenticated;
grant select, insert, update, delete on public.demand_offers to authenticated;

create or replace function private.fill_offer_seller_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare found_name text;
begin
  select coalesce(
    (select s.shop_name from public.shops s where s.owner_id = new.seller_id),
    (select p.full_name from public.profiles p where p.id = new.seller_id)
  ) into found_name;
  new.seller_name := coalesce(nullif(trim(found_name), ''), 'Seller');
  return new;
end;
$$;

create trigger demand_offers_fill_seller_name
  before insert on public.demand_offers
  for each row execute function private.fill_offer_seller_name();

create trigger demand_offers_set_updated_at
  before update on public.demand_offers
  for each row execute function private.set_updated_at();

create policy "Parties can view demand offers"
  on public.demand_offers for select
  to authenticated
  using (
    (select auth.uid()) = seller_id
    or exists (
      select 1 from public.demands d
      where d.id = demand_offers.demand_id and d.buyer_id = (select auth.uid())
    )
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  );

create policy "Sellers and admins can create offers"
  on public.demand_offers for insert
  to authenticated
  with check (
    (select auth.uid()) = seller_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = any (array['seller'::text, 'admin'::text])
    )
  );

create policy "Parties can update demand offers"
  on public.demand_offers for update
  to authenticated
  using (
    exists (
      select 1 from public.demands d
      where d.id = demand_offers.demand_id and d.buyer_id = (select auth.uid())
    )
    or (select auth.uid()) = seller_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  )
  with check (
    exists (
      select 1 from public.demands d
      where d.id = demand_offers.demand_id and d.buyer_id = (select auth.uid())
    )
    or (select auth.uid()) = seller_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  );

create policy "Sellers can withdraw own offers"
  on public.demand_offers for delete
  to authenticated
  using (
    (select auth.uid()) = seller_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  );

-- ---------------------------------------------------------------------------
-- public.orders & public.order_items
-- ---------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  buyer_name text not null default '',
  seller_id uuid not null references public.profiles (id) on delete cascade,
  seller_name text not null default '',
  region text not null check (region in ('UK', 'KR')),
  fulfillment text not null check (fulfillment in ('pickup', 'delivery')),
  delivery_address text not null default '' check (char_length(delivery_address) <= 300),
  payment_method text not null default 'bank-transfer' check (payment_method in ('bank-transfer', 'cash-on-pickup', 'card-demo')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'refunded')),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'ready', 'completed', 'cancelled')),
  total numeric(12, 2) not null check (total >= 0),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
grant select, insert, update on public.orders to authenticated;

create or replace function private.fill_order_names()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select coalesce(nullif(trim(p.full_name), ''), 'Buyer') into new.buyer_name
  from public.profiles p where p.id = new.buyer_id;

  select coalesce(
    (select s.shop_name from public.shops s where s.owner_id = new.seller_id),
    (select p.full_name from public.profiles p where p.id = new.seller_id),
    'Shop'
  ) into new.seller_name;
  return new;
end;
$$;

create trigger orders_fill_names
  before insert on public.orders
  for each row execute function private.fill_order_names();

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function private.set_updated_at();

create policy "Order parties can view orders"
  on public.orders for select
  to authenticated
  using (
    (select auth.uid()) = buyer_id
    or (select auth.uid()) = seller_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  );

create policy "Buyers and admins can place orders"
  on public.orders for insert
  to authenticated
  with check (
    (select auth.uid()) = buyer_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = any (array['buyer'::text, 'admin'::text])
    )
  );

create policy "Order parties can update orders"
  on public.orders for update
  to authenticated
  using (
    (select auth.uid()) = seller_id
    or (select auth.uid()) = buyer_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  )
  with check (
    (select auth.uid()) = seller_id
    or (select auth.uid()) = buyer_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  );

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  title text not null,
  unit text not null default 'each',
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0)
);

alter table public.order_items enable row level security;
revoke all on public.order_items from anon, authenticated;
grant select, insert on public.order_items to authenticated;

create policy "Order parties can view order items"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and (
          o.buyer_id = (select auth.uid())
          or o.seller_id = (select auth.uid())
          or exists (
            select 1 from public.profiles p
            where p.id = (select auth.uid()) and p.role = 'admin'::text
          )
        )
    )
  );

create policy "Buyers can insert own order items"
  on public.order_items for insert
  to authenticated
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and o.buyer_id = (select auth.uid())
    )
  );
