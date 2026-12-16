-- =====================================================================
--  Pheri Nepal: database setup (phase 1)
--  Paste this whole file into Supabase -> SQL Editor -> New query -> Run.
--  Safe to run again: it only creates what is missing and replaces policies.
-- =====================================================================

-- 1) Admins -----------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

drop policy if exists "admins read own row" on public.admins;
create policy "admins read own row" on public.admins for select to authenticated using (user_id = auth.uid());

-- 2) Profiles ---------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null default '' check (char_length(display_name) <= 60),
  city          text not null default '' check (char_length(city) <= 40),
  phone         text not null default '' check (char_length(phone) <= 20),
  whatsapp      boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Everyone may see a seller's name and city. Phone numbers are never readable directly:
-- a user reads their own through my_profile(), and buyers get a seller's through seller_contact().
revoke all on public.profiles from anon, authenticated;
grant select (id, display_name, city, created_at) on public.profiles to anon, authenticated;
grant update (display_name, city, phone, whatsapp) on public.profiles to authenticated;

drop policy if exists "profiles are readable" on public.profiles;
create policy "profiles are readable" on public.profiles for select to anon, authenticated using (true);
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create or replace function public.touch_profile()
returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end; $$;
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_profile();

create or replace function public.my_profile()
returns setof public.profiles language sql stable security definer set search_path = public as $$
  select * from public.profiles where id = auth.uid();
$$;
revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

-- Create a profile automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)), 60))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3) Listings ---------------------------------------------------------
create table if not exists public.listings (
  id           uuid primary key default gen_random_uuid(),
  seller_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  title        text not null check (char_length(title) between 3 and 80),
  description  text not null default '' check (char_length(description) <= 2000),
  category     text not null check (category in ('clothes','shoes','bags','accessories','electronics')),
  condition    text not null check (condition in ('new','likeNew','good','used')),
  price        integer not null check (price between 0 and 10000000),
  size         text not null default '' check (char_length(size) <= 20),
  brand        text not null default '' check (char_length(brand) <= 40),
  city         text not null check (char_length(city) between 2 and 40),
  images       text[] not null default '{}' check (cardinality(images) <= 5),
  status       text not null default 'active' check (status in ('active','sold','hidden')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists listings_status_created_idx on public.listings (status, created_at desc);
create index if not exists listings_seller_idx on public.listings (seller_id);
alter table public.listings enable row level security;

drop policy if exists "listings visible" on public.listings;
create policy "listings visible" on public.listings for select to anon, authenticated
  using (status in ('active','sold') or seller_id = auth.uid() or public.is_admin());
drop policy if exists "sellers create listings" on public.listings;
create policy "sellers create listings" on public.listings for insert to authenticated
  with check (seller_id = auth.uid() and status <> 'hidden');
drop policy if exists "sellers update own listings" on public.listings;
create policy "sellers update own listings" on public.listings for update to authenticated
  using (seller_id = auth.uid() or public.is_admin())
  with check (seller_id = auth.uid() or public.is_admin());
drop policy if exists "sellers delete own listings" on public.listings;
create policy "sellers delete own listings" on public.listings for delete to authenticated
  using (seller_id = auth.uid() or public.is_admin());

-- Sellers cannot un-hide a listing an admin has hidden, or move it to another seller.
create or replace function public.guard_listing_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.seller_id := old.seller_id;
  new.created_at := old.created_at;
  if not public.is_admin() then
    if old.status = 'hidden' and new.status <> 'hidden' then
      raise exception 'This listing was hidden by Pheri. Please contact us.';
    end if;
    if new.status = 'hidden' and old.status <> 'hidden' then
      raise exception 'Only Pheri admins can hide listings.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists listings_guard on public.listings;
create trigger listings_guard before update on public.listings
  for each row execute function public.guard_listing_update();

-- A seller may list at most 30 active items and 15 new items a day (spam brake).
create or replace function public.limit_listings()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.listings where seller_id = new.seller_id and created_at > now() - interval '1 day') >= 15 then
    raise exception 'Daily listing limit reached. Please try again tomorrow.';
  end if;
  if (select count(*) from public.listings where seller_id = new.seller_id and status = 'active') >= 30 then
    raise exception 'You already have 30 active listings. Mark some as sold first.';
  end if;
  return new;
end;
$$;
drop trigger if exists listings_limit on public.listings;
create trigger listings_limit before insert on public.listings
  for each row execute function public.limit_listings();

-- Seller contact details, only for signed-in users, only for visible listings.
create or replace function public.seller_contact(listing uuid)
returns table (phone text, whatsapp boolean)
language sql stable security definer set search_path = public as $$
  select p.phone, p.whatsapp
  from public.listings l join public.profiles p on p.id = l.seller_id
  where l.id = listing and l.status = 'active' and auth.uid() is not null;
$$;
revoke all on function public.seller_contact(uuid) from public, anon;
grant execute on function public.seller_contact(uuid) to authenticated;

-- 4) Saved items (favourites) ----------------------------------------
create table if not exists public.favourites (
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  listing_id  uuid not null references public.listings(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, listing_id)
);
alter table public.favourites enable row level security;
drop policy if exists "own favourites" on public.favourites;
create policy "own favourites" on public.favourites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 5) Reports ---------------------------------------------------------
create table if not exists public.reports (
  id           uuid primary key default gen_random_uuid(),
  listing_id   uuid not null references public.listings(id) on delete cascade,
  reporter_id  uuid not null references auth.users(id) on delete cascade default auth.uid(),
  reason       text not null check (char_length(reason) between 3 and 500),
  resolved     boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (listing_id, reporter_id)
);
alter table public.reports enable row level security;
drop policy if exists "users report" on public.reports;
create policy "users report" on public.reports for insert to authenticated with check (reporter_id = auth.uid());
drop policy if exists "admins read reports" on public.reports;
create policy "admins read reports" on public.reports for select to authenticated using (public.is_admin());
drop policy if exists "admins resolve reports" on public.reports;
create policy "admins resolve reports" on public.reports for update to authenticated using (public.is_admin());

-- 6) Contact form messages --------------------------------------------
create table if not exists public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 80),
  contact     text not null check (char_length(contact) between 5 and 120),
  role        text not null check (role in ('seller','buyer','partner','investor','advisor','other')),
  message     text not null default '' check (char_length(message) <= 1500),
  lang        text not null default 'en' check (lang in ('en','ne')),
  created_at  timestamptz not null default now()
);
alter table public.contact_messages enable row level security;
grant insert on public.contact_messages to anon, authenticated;
drop policy if exists "anyone can send" on public.contact_messages;
create policy "anyone can send" on public.contact_messages for insert to anon, authenticated with check (true);
drop policy if exists "admins read messages" on public.contact_messages;
create policy "admins read messages" on public.contact_messages for select to authenticated using (public.is_admin());

-- 7) Photo storage -----------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-images', 'listing-images', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "pheri photos public read" on storage.objects;
create policy "pheri photos public read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'listing-images');
drop policy if exists "pheri photos upload own folder" on storage.objects;
create policy "pheri photos upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "pheri photos delete own" on storage.objects;
create policy "pheri photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-images' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- =====================================================================
--  AFTER you have signed up on the website once, run this line on its own
--  to make your account the admin (it can hide listings and read messages):
--
--  insert into public.admins (user_id)
--  select id from auth.users where email = 'avinashdangol5@gmail.com'
--  on conflict do nothing;
-- =====================================================================
