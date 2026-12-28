-- Injera seller listings table, indexes, strict RLS, and listing-images storage bucket.
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  seller_name text not null default '',
  title text not null check (char_length(trim(title)) between 2 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  category text not null check (category in ('food-spices', 'traditional-goods', 'mix')),
  region text not null check (region in ('UK', 'KR')),
  city text not null check (char_length(trim(city)) between 2 and 80),
  neighborhood text not null default '' check (char_length(neighborhood) <= 80),
  price numeric(12, 2) not null check (price > 0),
  unit text not null default 'each' check (char_length(trim(unit)) between 1 and 40),
  fulfillment text not null default 'both' check (fulfillment in ('pickup', 'delivery', 'both')),
  schedule text not null default '' check (char_length(schedule) <= 120),
  contact_app text not null default 'WhatsApp' check (contact_app in ('WhatsApp', 'Telegram', 'KakaoTalk')),
  contact_handle text not null default '' check (char_length(contact_handle) <= 100),
  image_url text,
  status text not null default 'active' check (status in ('draft', 'active', 'paused', 'sold')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists listings_seller_id_idx on public.listings (seller_id);
create index if not exists listings_public_feed_idx on public.listings (status, region, category, created_at desc);

alter table public.listings enable row level security;

revoke all on public.listings from anon, authenticated;
grant select on public.listings to anon, authenticated;
grant insert, update, delete on public.listings to authenticated;

drop policy if exists "Anyone can view active listings" on public.listings;
create policy "Anyone can view active listings"
  on public.listings
  for select
  to anon, authenticated
  using (status = 'active');

drop policy if exists "Sellers can view own listings" on public.listings;
create policy "Sellers can view own listings"
  on public.listings
  for select
  to authenticated
  using ((select auth.uid()) = seller_id);

drop policy if exists "Admins can view all listings" on public.listings;
create policy "Admins can view all listings"
  on public.listings
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "Sellers and admins can create own listings" on public.listings;
create policy "Sellers and admins can create own listings"
  on public.listings
  for insert
  to authenticated
  with check (
    (select auth.uid()) = seller_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('seller', 'admin')
    )
  );

drop policy if exists "Sellers can update own listings" on public.listings;
create policy "Sellers can update own listings"
  on public.listings
  for update
  to authenticated
  using ((select auth.uid()) = seller_id)
  with check ((select auth.uid()) = seller_id);

drop policy if exists "Admins can update any listing" on public.listings;
create policy "Admins can update any listing"
  on public.listings
  for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "Sellers can delete own listings" on public.listings;
create policy "Sellers can delete own listings"
  on public.listings
  for delete
  to authenticated
  using ((select auth.uid()) = seller_id);

drop policy if exists "Admins can delete any listing" on public.listings;
create policy "Admins can delete any listing"
  on public.listings
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create or replace function private.fill_listing_seller_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_name text;
begin
  select p.full_name into found_name
  from public.profiles p
  where p.id = new.seller_id;

  new.seller_name := coalesce(nullif(trim(found_name), ''), 'Community Seller');
  return new;
end;
$$;

drop trigger if exists listings_fill_seller_name on public.listings;
create trigger listings_fill_seller_name
  before insert on public.listings
  for each row execute function private.fill_listing_seller_name();

drop trigger if exists listings_set_updated_at on public.listings;
create trigger listings_set_updated_at
  before update on public.listings
  for each row execute function private.set_updated_at();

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

drop policy if exists "Public can read listing images" on storage.objects;
create policy "Public can read listing images"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'listing-images');

drop policy if exists "Sellers can upload listing images" on storage.objects;
create policy "Sellers can upload listing images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('seller', 'admin')
    )
  );

drop policy if exists "Sellers can update own listing images" on storage.objects;
create policy "Sellers can update own listing images"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Sellers can delete own listing images" on storage.objects;
create policy "Sellers can delete own listing images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
