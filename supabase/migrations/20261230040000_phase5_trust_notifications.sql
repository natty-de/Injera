-- Phase 5: Reviews, in-app notifications (trigger-only), and trust checks.
-- IMPORTANT: DO NOT APPLY until reviewed and approved.
-- Requires Phases 1–4 migrations to already be applied.

-- ---------------------------------------------------------------------------
-- 1. public.reviews (one per completed order; seller replies without editing review)
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid unique not null references public.orders (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  seller_reply text not null default '' check (char_length(seller_reply) <= 1000),
  seller_replied_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists reviews_seller_idx on public.reviews (seller_id, created_at desc);

alter table public.reviews enable row level security;
revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;

-- No reference to public.profiles inside anon policy.
drop policy if exists "Anyone can view active reviews" on public.reviews;
create policy "Anyone can view active reviews"
  on public.reviews for select
  to anon, authenticated
  using (
    private.is_active_user(buyer_id)
    and private.is_active_user(seller_id)
  );

drop policy if exists "Parties and admins can view own reviews" on public.reviews;
create policy "Parties and admins can view own reviews"
  on public.reviews for select
  to authenticated
  using (
    (select auth.uid()) = buyer_id
    or (select auth.uid()) = seller_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create or replace function public.submit_order_review(
  p_order_id uuid,
  p_rating integer,
  p_comment text default ''
)
returns public.reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_order public.orders;
  v_review public.reviews;
  v_comment text := left(trim(coalesce(p_comment, '')), 1000);
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not private.is_active_user(v_uid) then
    raise exception 'Your account is suspended.' using errcode = '42501';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be between 1 and 5.' using errcode = '22023';
  end if;

  select * into v_order
  from public.orders o
  where o.id = p_order_id;

  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if v_order.buyer_id <> v_uid then
    raise exception 'Only the buyer of this order can leave a review.' using errcode = '42501';
  end if;
  if v_order.status <> 'completed' then
    raise exception 'You can only review a completed order.' using errcode = '22023';
  end if;
  if exists (select 1 from public.reviews r where r.order_id = p_order_id) then
    raise exception 'You have already reviewed this order.' using errcode = '23505';
  end if;

  insert into public.reviews (order_id, buyer_id, seller_id, rating, comment)
  values (p_order_id, v_uid, v_order.seller_id, p_rating, v_comment)
  returning * into v_review;

  return v_review;
end;
$$;

revoke execute on function public.submit_order_review(uuid, integer, text) from public, anon;
grant execute on function public.submit_order_review(uuid, integer, text) to authenticated;

create or replace function public.reply_to_review(
  p_review_id uuid,
  p_reply text
)
returns public.reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_review public.reviews;
  v_reply text := left(trim(coalesce(p_reply, '')), 1000);
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not private.is_active_user(v_uid) then
    raise exception 'Your account is suspended.' using errcode = '42501';
  end if;
  if char_length(v_reply) < 1 then
    raise exception 'Reply cannot be empty.' using errcode = '22023';
  end if;

  select * into v_review from public.reviews r where r.id = p_review_id for update;
  if not found then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;
  if v_review.seller_id <> v_uid then
    raise exception 'Only the reviewed seller can reply.' using errcode = '42501';
  end if;

  -- Updates ONLY seller_reply and seller_replied_at — never touches rating or comment.
  update public.reviews
  set seller_reply = v_reply, seller_replied_at = now()
  where id = p_review_id
  returning * into v_review;

  return v_review;
end;
$$;

revoke execute on function public.reply_to_review(uuid, text) from public, anon;
grant execute on function public.reply_to_review(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. public.notifications (trigger-created only; users read own & mark read only)
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (
    kind in (
      'order_placed',
      'order_status',
      'order_cancelled',
      'offer_received',
      'offer_decision',
      'review_received',
      'preorder_reserved',
      'preorder_cancelled'
    )
  ),
  title text not null,
  body text not null default '',
  link text not null default '/home',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;

drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications"
  on public.notifications for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users mark own notifications read" on public.notifications;
create policy "Users mark own notifications read"
  on public.notifications for update
  to authenticated
  using ((select auth.uid()) = user_id and private.is_active_user((select auth.uid())))
  with check ((select auth.uid()) = user_id);

create or replace function private.notify_order_placed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, kind, title, body, link)
  values (
    new.seller_id,
    'order_placed',
    'New order received',
    'Order placed by ' || coalesce(nullif(trim(new.buyer_name), ''), 'a buyer') || '.',
    '/seller/orders'
  );
  return new;
end;
$$;

create or replace function private.notify_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'cancelled' and old.status <> 'cancelled' then
      insert into public.notifications (user_id, kind, title, body, link)
      values (
        new.seller_id,
        'order_cancelled',
        'Order cancelled',
        coalesce(nullif(trim(new.buyer_name), ''), 'A buyer') || ' cancelled an order. Stock has been returned.',
        '/seller/orders'
      );
    else
      insert into public.notifications (user_id, kind, title, body, link)
      values (
        new.buyer_id,
        'order_status',
        'Order ' || new.status,
        'Your order with ' || coalesce(nullif(trim(new.seller_name), ''), 'the shop') || ' is now ' || new.status || '.',
        '/orders'
      );
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.notify_offer_received()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buyer_id uuid;
  v_title text;
begin
  select d.buyer_id, d.title into v_buyer_id, v_title
  from public.demands d where d.id = new.demand_id;

  if v_buyer_id is not null then
    insert into public.notifications (user_id, kind, title, body, link)
    values (
      v_buyer_id,
      'offer_received',
      'New offer on your demand',
      coalesce(nullif(trim(new.seller_name), ''), 'A seller') || ' sent an offer for "' || coalesce(v_title, 'your request') || '".',
      '/my-demands'
    );
  end if;
  return new;
end;
$$;

create or replace function private.notify_offer_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status and new.status in ('accepted', 'declined') then
    insert into public.notifications (user_id, kind, title, body, link)
    values (
      new.seller_id,
      'offer_decision',
      'Offer ' || new.status,
      'Your offer was ' || new.status || ' by the buyer.',
      '/seller/offers'
    );
  end if;
  return new;
end;
$$;

create or replace function private.notify_review_received()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, kind, title, body, link)
  values (
    new.seller_id,
    'review_received',
    'New ' || new.rating || '-star review',
    left(coalesce(new.comment, ''), 120),
    '/store?id=' || new.seller_id::text
  );
  return new;
end;
$$;

revoke execute on function private.notify_order_placed() from public, anon;
revoke execute on function private.notify_order_status() from public, anon;
revoke execute on function private.notify_offer_received() from public, anon;
revoke execute on function private.notify_offer_decision() from public, anon;
revoke execute on function private.notify_review_received() from public, anon;

drop trigger if exists orders_notify_placed on public.orders;
create trigger orders_notify_placed
  after insert on public.orders
  for each row execute function private.notify_order_placed();

drop trigger if exists orders_notify_status on public.orders;
create trigger orders_notify_status
  after update of status on public.orders
  for each row execute function private.notify_order_status();

drop trigger if exists demand_offers_notify_received on public.demand_offers;
create trigger demand_offers_notify_received
  after insert on public.demand_offers
  for each row execute function private.notify_offer_received();

drop trigger if exists demand_offers_notify_decision on public.demand_offers;
create trigger demand_offers_notify_decision
  after update of status on public.demand_offers
  for each row execute function private.notify_offer_decision();

drop trigger if exists reviews_notify_received on public.reviews;
create trigger reviews_notify_received
  after insert on public.reviews
  for each row execute function private.notify_review_received();
