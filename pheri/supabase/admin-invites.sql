-- Emails that become admins automatically when they sign up (run in the SQL editor).
-- To invite another admin later:
--   insert into public.admin_invites (email) values ('someone@example.com') on conflict do nothing;
create table if not exists public.admin_invites (email text primary key);
alter table public.admin_invites enable row level security;
revoke all on public.admin_invites from anon, authenticated;

create or replace function public.apply_admin_invite()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.admin_invites where lower(email) = lower(new.email)) then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists on_auth_user_admin_invite on auth.users;
create trigger on_auth_user_admin_invite after insert on auth.users
  for each row execute function public.apply_admin_invite();
