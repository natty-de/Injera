-- Phase 3: Add optional profile preference fields for /account page.
-- NOTE: New migration — do NOT modify older migrations. Review before applying to live DB.

alter table public.profiles
  add column if not exists city text not null default '' check (char_length(city) <= 80),
  add column if not exists region text not null default 'UK' check (region in ('UK', 'KR')),
  add column if not exists contact_app text not null default 'WhatsApp' check (contact_app in ('WhatsApp', 'Telegram', 'KakaoTalk')),
  add column if not exists contact_handle text not null default '' check (char_length(contact_handle) <= 100);

-- Column-level UPDATE grant: explicitly NEVER includes role or id.
revoke update on public.profiles from anon, authenticated;
grant update (full_name, city, region, contact_app, contact_handle, updated_at)
  on public.profiles to authenticated;
