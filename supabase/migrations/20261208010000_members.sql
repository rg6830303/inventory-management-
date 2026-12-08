-- =====================================================================
-- Invite-only access: a signed-in user only gets access when listed in
-- public.members. Accounts are created by admins (service role), so a
-- direct call to the Supabase sign-up API grants nothing.
-- =====================================================================

create table if not exists public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'staff' check (role in ('admin', 'staff')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where user_id = auth.uid() and active);
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where user_id = auth.uid() and active and role = 'admin');
$$;

revoke all on function public.is_member() from public, anon;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_member() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- stock functions require membership, not just a session
create or replace function public._require_user()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_member() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
end $$;

-- rewrite policies to require membership
do $$
declare t text;
begin
  foreach t in array array['items','systems','locations','stages','stage_inputs'] loop
    execute format('drop policy if exists %1$s_all on public.%1$s', t);
    execute format('create policy %1$s_all on public.%1$s for all to authenticated using (public.is_member()) with check (public.is_member())', t);
  end loop;
  foreach t in array array['transactions','stock_moves','app_settings'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select to authenticated using (public.is_member())', t);
  end loop;
end $$;

drop policy if exists app_settings_update on public.app_settings;
create policy app_settings_update on public.app_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

alter table public.members enable row level security;
drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- writes to members only via service role (admin Users page)
revoke insert, update, delete on public.members from anon, authenticated;
