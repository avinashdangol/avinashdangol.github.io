-- =====================================================================
--  Pheri Nepal: order and delivery tracking (run after chat.sql)
--  TEST MODE: Pheri does not take or hold any money. Statuses are set by
--  the buyer, the seller and admins by hand. Safe to run again.
-- =====================================================================

create table if not exists public.orders (
  id               uuid primary key default gen_random_uuid(),
  listing_id       uuid references public.listings(id) on delete set null,
  conversation_id  uuid references public.conversations(id) on delete set null,
  buyer_id         uuid not null references public.profiles(id) on delete cascade,
  seller_id        uuid not null references public.profiles(id) on delete cascade,
  title            text not null,
  amount           integer not null check (amount between 1 and 10000000),
  method           text not null default 'meetup' check (method in ('meetup','courier')),
  status           text not null default 'agreed'
                   check (status in ('agreed','shipped','completed','disputed','refunded','cancelled')),
  courier          text check (char_length(courier) <= 60),
  tracking_no      text check (char_length(tracking_no) <= 80),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index if not exists orders_seller_idx on public.orders (seller_id, created_at desc);
-- At most one open order per chat.
create unique index if not exists orders_one_open_per_chat on public.orders (conversation_id)
  where status in ('agreed','shipped','disputed');
alter table public.orders enable row level security;

drop policy if exists "order parties and admins read" on public.orders;
create policy "order parties and admins read" on public.orders for select to authenticated
  using (auth.uid() in (buyer_id, seller_id) or public.is_admin());
-- No direct writes: everything goes through the functions below.
revoke insert, update, delete on public.orders from anon, authenticated;
grant select on public.orders to authenticated;

-- Tracking history: one line per step.
create table if not exists public.order_events (
  id         bigint generated always as identity primary key,
  order_id   uuid not null references public.orders(id) on delete cascade,
  actor_id   uuid references public.profiles(id) on delete set null,
  role       text not null check (role in ('buyer','seller','admin')),
  status     text not null,
  note       text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_idx on public.order_events (order_id, created_at);
alter table public.order_events enable row level security;
drop policy if exists "order events readable by parties and admins" on public.order_events;
create policy "order events readable by parties and admins" on public.order_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (auth.uid() in (o.buyer_id, o.seller_id) or public.is_admin())));
revoke insert, update, delete on public.order_events from anon, authenticated;
grant select on public.order_events to authenticated;

-- Start an order from a chat (buyer or seller).
create or replace function public.create_order(conv uuid, amount integer, method text default 'meetup')
returns uuid language plpgsql security definer set search_path = public as $$
declare c record; l record; oid uuid; r text;
begin
  select * into c from public.conversations where id = conv;
  if c is null or auth.uid() not in (c.buyer_id, c.seller_id) then raise exception 'Not allowed'; end if;
  select * into l from public.listings where id = c.listing_id;
  if l is null or l.status <> 'active' then raise exception 'This item is no longer available.'; end if;
  if amount is null or amount < 1 then raise exception 'Enter a valid price.'; end if;
  if method not in ('meetup','courier') then raise exception 'Choose meetup or courier.'; end if;
  if exists (select 1 from public.orders where conversation_id = conv and status in ('agreed','shipped','disputed')) then
    raise exception 'There is already an open order in this chat.';
  end if;
  r := case when auth.uid() = c.buyer_id then 'buyer' else 'seller' end;
  insert into public.orders (listing_id, conversation_id, buyer_id, seller_id, title, amount, method)
    values (l.id, conv, c.buyer_id, c.seller_id, l.title, amount, method) returning id into oid;
  insert into public.order_events (order_id, actor_id, role, status) values (oid, auth.uid(), r, 'agreed');
  return oid;
end;
$$;
revoke all on function public.create_order(uuid, integer, text) from public, anon;
grant execute on function public.create_order(uuid, integer, text) to authenticated;

-- Move an order forward. Who may do what:
--   seller: ship (agreed -> shipped; courier orders need courier + tracking no.), cancel (agreed)
--   buyer:  received (shipped -> completed), dispute (agreed/shipped -> disputed, note needed), cancel (agreed)
--   admin:  release (disputed -> completed), refund (disputed -> refunded), cancel (any open)
create or replace function public.update_order(ord uuid, action text, p_courier text default null, p_tracking text default null, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare o record; r text; ns text;
begin
  select * into o from public.orders where id = ord for update;
  if o is null then raise exception 'Order not found.'; end if;
  if auth.uid() = o.seller_id then r := 'seller';
  elsif auth.uid() = o.buyer_id then r := 'buyer';
  elsif public.is_admin() then r := 'admin';
  else raise exception 'Not allowed'; end if;
  -- An admin who is also a party acts as admin only on disputes.
  if public.is_admin() and o.status = 'disputed' and action in ('release','refund') then r := 'admin'; end if;

  if action = 'ship' and r = 'seller' and o.status = 'agreed' then
    if o.method = 'courier' and (coalesce(trim(p_courier),'') = '' or coalesce(trim(p_tracking),'') = '') then
      raise exception 'Add the courier name and tracking number.';
    end if;
    ns := 'shipped';
    update public.orders set courier = nullif(trim(p_courier),''), tracking_no = nullif(trim(p_tracking),'') where id = ord;
  elsif action = 'received' and r = 'buyer' and o.status = 'shipped' then ns := 'completed';
  elsif action = 'dispute' and r = 'buyer' and o.status in ('agreed','shipped') then
    if coalesce(trim(p_note),'') = '' then raise exception 'Tell us what went wrong.'; end if;
    ns := 'disputed';
  elsif action = 'cancel' and r in ('buyer','seller') and o.status = 'agreed' then ns := 'cancelled';
  elsif action = 'cancel' and r = 'admin' and o.status in ('agreed','shipped','disputed') then ns := 'cancelled';
  elsif action = 'release' and r = 'admin' and o.status = 'disputed' then ns := 'completed';
  elsif action = 'refund' and r = 'admin' and o.status = 'disputed' then ns := 'refunded';
  elsif action = 'note' and r = 'admin' then ns := o.status;
  else raise exception 'This step is not possible now.';
  end if;

  update public.orders set status = ns, updated_at = now() where id = ord;
  insert into public.order_events (order_id, actor_id, role, status, note)
    values (ord, auth.uid(), r, case when action = 'note' then 'note' else ns end, nullif(left(trim(coalesce(p_note,'')), 500),''));
  -- A finished sale marks the listing as sold.
  if ns = 'completed' and o.listing_id is not null then
    update public.listings set status = 'sold' where id = o.listing_id and status = 'active';
  end if;
  return ns;
end;
$$;
revoke all on function public.update_order(uuid, text, text, text, text) from public, anon;
grant execute on function public.update_order(uuid, text, text, text, text) to authenticated;
