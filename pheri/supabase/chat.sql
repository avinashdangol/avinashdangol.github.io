-- =====================================================================
--  Pheri Nepal: chat and price offers (run after setup.sql)
--  Safe to run again.
-- =====================================================================

-- Electronics joins the categories.
alter table public.listings drop constraint if exists listings_category_check;
alter table public.listings add constraint listings_category_check
  check (category in ('clothes','shoes','bags','accessories','electronics'));

-- Sellers can say whether the price is open to offers.
alter table public.listings add column if not exists negotiable boolean not null default true;

-- 1) Conversations: one per buyer per listing --------------------------
create table if not exists public.conversations (
  id                uuid primary key default gen_random_uuid(),
  listing_id        uuid not null references public.listings(id) on delete cascade,
  buyer_id          uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  seller_id         uuid not null references public.profiles(id) on delete cascade,
  created_at        timestamptz not null default now(),
  last_message_at   timestamptz not null default now(),
  last_message      text not null default '',
  buyer_read_at     timestamptz not null default now(),
  seller_read_at    timestamptz not null default 'epoch',
  unique (listing_id, buyer_id)
);
create index if not exists conversations_buyer_idx on public.conversations (buyer_id, last_message_at desc);
create index if not exists conversations_seller_idx on public.conversations (seller_id, last_message_at desc);
alter table public.conversations enable row level security;

drop policy if exists "participants read conversations" on public.conversations;
create policy "participants read conversations" on public.conversations for select to authenticated
  using (auth.uid() in (buyer_id, seller_id));
drop policy if exists "buyers start conversations" on public.conversations;
create policy "buyers start conversations" on public.conversations for insert to authenticated
  with check (buyer_id = auth.uid());
revoke update, delete on public.conversations from anon, authenticated;

-- The seller always comes from the listing; buyers cannot chat with themselves
-- or about hidden / sold items.
create or replace function public.prepare_conversation()
returns trigger language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select seller_id, status into l from public.listings where id = new.listing_id;
  if l is null or l.status <> 'active' then raise exception 'This item is no longer available.'; end if;
  if l.seller_id = new.buyer_id then raise exception 'You cannot message yourself.'; end if;
  new.seller_id := l.seller_id;
  new.buyer_read_at := now();
  new.seller_read_at := 'epoch';
  return new;
end;
$$;
drop trigger if exists conversations_prepare on public.conversations;
create trigger conversations_prepare before insert on public.conversations
  for each row execute function public.prepare_conversation();

-- 2) Messages and offers ----------------------------------------------
create table if not exists public.messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.conversations(id) on delete cascade,
  sender_id        uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  body             text not null default '' check (char_length(body) <= 1000),
  offer_amount     integer check (offer_amount between 1 and 10000000),
  offer_status     text check (offer_status in ('pending','accepted','declined','withdrawn')),
  created_at       timestamptz not null default now(),
  check (char_length(body) > 0 or offer_amount is not null)
);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at);
alter table public.messages enable row level security;

create or replace function public.is_participant(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversations c where c.id = conv and auth.uid() in (c.buyer_id, c.seller_id));
$$;

drop policy if exists "participants read messages" on public.messages;
create policy "participants read messages" on public.messages for select to authenticated
  using (public.is_participant(conversation_id));
drop policy if exists "participants send messages" on public.messages;
create policy "participants send messages" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_participant(conversation_id));
revoke update, delete on public.messages from anon, authenticated;

-- New offers start as pending; a new offer from the same person withdraws their older one.
-- Each message updates the conversation preview and the sender's read time.
-- Spam brake: at most 30 messages a minute per person.
create or replace function public.on_new_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare c record;
begin
  if (select count(*) from public.messages where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'You are sending messages too fast. Please wait a moment.';
  end if;
  -- Offer result lines can only come from respond_offer().
  if (new.body like '✓ offer-%' or new.body like '✗ offer-%') and coalesce(current_setting('pheri.sys', true), '') <> '1' then
    raise exception 'Not allowed';
  end if;
  select * into c from public.conversations where id = new.conversation_id;
  if new.offer_amount is not null then
    new.offer_status := 'pending';
    update public.messages set offer_status = 'withdrawn'
      where conversation_id = new.conversation_id and sender_id = new.sender_id and offer_status = 'pending';
  else
    new.offer_status := null;
  end if;
  update public.conversations set
    last_message_at = now(),
    last_message = case when new.offer_amount is not null then 'offer:' || new.offer_amount else left(new.body, 120) end,
    buyer_read_at = case when new.sender_id = c.buyer_id then now() else buyer_read_at end,
    seller_read_at = case when new.sender_id = c.seller_id then now() else seller_read_at end
  where id = new.conversation_id;
  return new;
end;
$$;
drop trigger if exists messages_new on public.messages;
create trigger messages_new before insert on public.messages
  for each row execute function public.on_new_message();

-- Accept or decline an offer: only the other person in the chat can answer it.
create or replace function public.respond_offer(message uuid, accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare m record;
begin
  select msg.*, c.buyer_id, c.seller_id into m
    from public.messages msg join public.conversations c on c.id = msg.conversation_id
    where msg.id = message;
  if m is null or auth.uid() not in (m.buyer_id, m.seller_id) then raise exception 'Not allowed'; end if;
  if m.sender_id = auth.uid() then raise exception 'You cannot answer your own offer.'; end if;
  if m.offer_status <> 'pending' then raise exception 'This offer was already answered.'; end if;
  perform set_config('pheri.sys', '1', true);
  update public.messages set offer_status = case when accept then 'accepted' else 'declined' end where id = message;
  insert into public.messages (conversation_id, sender_id, body)
    values (m.conversation_id, auth.uid(), case when accept then '✓ offer-accepted:' || m.offer_amount else '✗ offer-declined:' || m.offer_amount end);
  perform set_config('pheri.sys', '', true);
  return case when accept then 'accepted' else 'declined' end;
end;
$$;
revoke all on function public.respond_offer(uuid, boolean) from public, anon;
grant execute on function public.respond_offer(uuid, boolean) to authenticated;

-- Mark a conversation as read for the current user.
create or replace function public.mark_read(conv uuid)
returns void language sql security definer set search_path = public as $$
  update public.conversations set
    buyer_read_at = case when buyer_id = auth.uid() then now() else buyer_read_at end,
    seller_read_at = case when seller_id = auth.uid() then now() else seller_read_at end
  where id = conv and auth.uid() in (buyer_id, seller_id);
$$;
revoke all on function public.mark_read(uuid) from public, anon;
grant execute on function public.mark_read(uuid) to authenticated;

-- Number of conversations with unread messages, for the header badge.
create or replace function public.unread_count()
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.conversations c
  where c.last_message <> ''
    and ((c.buyer_id = auth.uid() and c.last_message_at > c.buyer_read_at)
      or (c.seller_id = auth.uid() and c.last_message_at > c.seller_read_at));
$$;
revoke all on function public.unread_count() from public, anon;
grant execute on function public.unread_count() to authenticated;

-- 3) Live updates ------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'conversations') then
      alter publication supabase_realtime add table public.conversations;
    end if;
  end if;
end $$;
