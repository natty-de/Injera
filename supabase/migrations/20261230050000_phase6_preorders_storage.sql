-- Phase 6: Weekly injera pre-order batches, holiday collections, multiple listing photos,
-- and strict Storage upload policies (folder = auth.uid(), size <= 5 MB, JPEG/PNG/WebP,
-- active non-suspended sellers/admins only).
-- IMPORTANT: DO NOT APPLY until reviewed and approved.
-- Requires Phases 1–5 migrations to already be applied.

-- ---------------------------------------------------------------------------
-- 1. Holiday collections columns on listings (safe additive defaults)
-- ---------------------------------------------------------------------------
alter table public.listings
  add column if not exists collection_slug text check (collection_slug is null or collection_slug in ('enkutatash', 'genna', 'timkat', 'fasika')),
  add column if not exists order_by_date text not null default '' check (char_length(order_by_date) <= 40);

grant insert (collection_slug, order_by_date) on public.listings to authenticated;
grant update (collection_slug, order_by_date) on public.listings to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Multiple photos per listing + strict listing-images storage policies
-- ---------------------------------------------------------------------------
create table if not exists public.listing_photos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  url text not null check (char_length(url) <= 1000),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now()
);

create index if not exists listing_photos_listing_idx on public.listing_photos (listing_id, sort_order asc);

alter table public.listing_photos enable row level security;
revoke all on public.listing_photos from anon, authenticated;
grant select on public.listing_photos to anon, authenticated;
grant insert (listing_id, owner_id, url, sort_order) on public.listing_photos to authenticated;
grant delete on public.listing_photos to authenticated;

-- No reference to public.profiles inside anon policy.
drop policy if exists "Anyone can view active listing photos" on public.listing_photos;
create policy "Anyone can view active listing photos"
  on public.listing_photos for select
  to anon, authenticated
  using (
    private.is_active_user(owner_id)
    and exists (
      select 1 from public.listings l
      where l.id = listing_photos.listing_id
        and l.status = 'active'
        and l.is_hidden = false
    )
  );

drop policy if exists "Owners manage own listing photos" on public.listing_photos;
create policy "Active owners insert own listing photos"
  on public.listing_photos for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and private.is_active_user((select auth.uid()))
    and exists (
      select 1 from public.listings l
      where l.id = listing_photos.listing_id
        and l.seller_id = (select auth.uid())
        and l.is_hidden = false
    )
  );

create policy "Active owners delete own listing photos"
  on public.listing_photos for delete
  to authenticated
  using (
    (select auth.uid()) = owner_id
    and private.is_active_user((select auth.uid()))
  );

-- Re-affirm strict Storage bucket & folder policies with suspension enforcement.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'listing-images',
  'listing-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Sellers can upload listing images" on storage.objects;
create policy "Sellers can upload listing images"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.is_active_user((select auth.uid()))
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('seller', 'admin')
    )
  );

drop policy if exists "Sellers can update own listing images" on storage.objects;
create policy "Sellers can update own listing images"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.is_active_user((select auth.uid()))
  )
  with check (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.is_active_user((select auth.uid()))
  );

drop policy if exists "Sellers can delete own listing images" on storage.objects;
create policy "Sellers can delete own listing images"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.is_active_user((select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- 3. Weekly injera pre-order batches & reservations (race-safe row locks)
-- ---------------------------------------------------------------------------
create table if not exists public.preorder_batches (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 120),
  bake_day text not null check (char_length(trim(bake_day)) between 2 and 60),
  order_by_at timestamptz not null,
  price numeric(12, 2) not null check (price > 0),
  region text not null check (region in ('UK', 'KR')),
  unit text not null default 'pack of 10' check (char_length(trim(unit)) between 1 and 40),
  max_qty integer not null check (max_qty between 1 and 500),
  reserved_qty integer not null default 0 check (reserved_qty >= 0 and reserved_qty <= max_qty),
  status text not null default 'open' check (status in ('open', 'closed')),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists preorder_batches_open_idx on public.preorder_batches (status, order_by_at asc);

alter table public.preorder_batches enable row level security;
revoke all on public.preorder_batches from anon, authenticated;
grant select on public.preorder_batches to anon, authenticated;
grant insert (seller_id, title, bake_day, order_by_at, price, region, unit, max_qty, status)
  on public.preorder_batches to authenticated;
grant update (title, bake_day, order_by_at, price, region, unit, max_qty, status, updated_at)
  on public.preorder_batches to authenticated;

create trigger preorder_batches_set_updated_at
  before update on public.preorder_batches
  for each row execute function private.set_updated_at();

-- No reference to public.profiles inside anon policy.
create policy "Anyone can view open active batches"
  on public.preorder_batches for select
  to anon, authenticated
  using (
    status = 'open'
    and is_hidden = false
    and private.is_active_user(seller_id)
  );

create policy "Sellers view own batches"
  on public.preorder_batches for select
  to authenticated
  using ((select auth.uid()) = seller_id);

create policy "Admins view all batches"
  on public.preorder_batches for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy "Active sellers create own batches"
  on public.preorder_batches for insert
  to authenticated
  with check (
    (select auth.uid()) = seller_id
    and private.is_active_user((select auth.uid()))
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('seller', 'admin')
    )
  );

create policy "Active sellers update own batches"
  on public.preorder_batches for update
  to authenticated
  using ((select auth.uid()) = seller_id and private.is_active_user((select auth.uid())))
  with check ((select auth.uid()) = seller_id and private.is_active_user((select auth.uid())));

create table if not exists public.preorder_reservations (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.preorder_batches (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  quantity integer not null check (quantity > 0),
  note text not null default '' check (char_length(note) <= 300),
  status text not null default 'reserved' check (status in ('reserved', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists preorder_reservations_buyer_idx on public.preorder_reservations (buyer_id, created_at desc);

alter table public.preorder_reservations enable row level security;
revoke all on public.preorder_reservations from anon, authenticated;
grant select on public.preorder_reservations to authenticated;

create trigger preorder_reservations_set_updated_at
  before update on public.preorder_reservations
  for each row execute function private.set_updated_at();

create policy "Parties and admins view reservations"
  on public.preorder_reservations for select
  to authenticated
  using (
    (select auth.uid()) = buyer_id
    or exists (
      select 1 from public.preorder_batches b
      where b.id = preorder_reservations.batch_id and b.seller_id = (select auth.uid())
    )
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create or replace function public.reserve_preorder(
  p_batch_id uuid,
  p_quantity integer,
  p_note text default ''
)
returns public.preorder_reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_batch public.preorder_batches;
  v_res public.preorder_reservations;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not private.is_active_user(v_uid) then
    raise exception 'Your account is suspended.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be at least 1.' using errcode = '22023';
  end if;

  -- Lock batch row FOR UPDATE so simultaneous reservations can NEVER exceed max_qty.
  select * into v_batch
  from public.preorder_batches b
  where b.id = p_batch_id
  for update;

  if not found then
    raise exception 'Pre-order batch not found.' using errcode = 'P0002';
  end if;
  if v_batch.is_hidden or v_batch.status <> 'open' then
    raise exception 'This batch is closed.' using errcode = '22023';
  end if;
  if not private.is_active_user(v_batch.seller_id) then
    raise exception 'This seller is currently unavailable.' using errcode = '42501';
  end if;
  if v_batch.seller_id = v_uid then
    raise exception 'You cannot reserve your own batch.' using errcode = '42501';
  end if;
  if v_batch.order_by_at <= now() then
    raise exception 'The order-by deadline for this batch has passed.' using errcode = '22023';
  end if;
  if v_batch.reserved_qty + p_quantity > v_batch.max_qty then
    raise exception 'Not enough places left in this batch (% left).', (v_batch.max_qty - v_batch.reserved_qty) using errcode = '22023';
  end if;

  update public.preorder_batches
  set reserved_qty = reserved_qty + p_quantity
  where id = p_batch_id;

  insert into public.preorder_reservations (batch_id, buyer_id, quantity, note, status)
  values (p_batch_id, v_uid, p_quantity, left(trim(coalesce(p_note, '')), 300), 'reserved')
  returning * into v_res;

  return v_res;
end;
$$;

revoke execute on function public.reserve_preorder(uuid, integer, text) from public, anon;
grant execute on function public.reserve_preorder(uuid, integer, text) to authenticated;

create or replace function public.cancel_preorder(p_reservation_id uuid)
returns public.preorder_reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_res public.preorder_reservations;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  select p.role into v_role from public.profiles p where p.id = v_uid;
  if v_role is null then
    raise exception 'Profile not found.' using errcode = '42501';
  end if;
  if not private.is_active_user(v_uid) and v_role <> 'admin' then
    raise exception 'Your account is suspended.' using errcode = '42501';
  end if;

  select * into v_res
  from public.preorder_reservations r
  where r.id = p_reservation_id
  for update;

  if not found then
    raise exception 'Reservation not found.' using errcode = 'P0002';
  end if;
  if v_res.buyer_id <> v_uid and v_role <> 'admin' then
    raise exception 'Only the buyer can cancel this reservation.' using errcode = '42501';
  end if;

  -- Idempotent: frees the batch place EXACTLY ONCE.
  if v_res.status = 'cancelled' then
    return v_res;
  end if;

  perform 1 from public.preorder_batches b where b.id = v_res.batch_id for update;

  update public.preorder_batches
  set reserved_qty = greatest(0, reserved_qty - v_res.quantity)
  where id = v_res.batch_id;

  update public.preorder_reservations
  set status = 'cancelled'
  where id = p_reservation_id
  returning * into v_res;

  return v_res;
end;
$$;

revoke execute on function public.cancel_preorder(uuid) from public, anon;
grant execute on function public.cancel_preorder(uuid) to authenticated;
