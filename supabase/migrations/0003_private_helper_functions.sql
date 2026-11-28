-- Fungsi pembantu RLS dipindah ke skema `private` yang tidak diekspos lewat API (/rest/v1/rpc),
-- dan fungsi trigger tidak bisa dipanggil langsung oleh siapa pun (temuan Supabase advisor 0028/0029).
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active
  );
$$;

create function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active
  );
$$;

revoke execute on function private.is_admin() from public, anon;
revoke execute on function private.is_active_user() from public, anon;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_active_user() to authenticated;

drop policy "admin membaca semua profil" on public.profiles;
drop policy "admin mengubah profil" on public.profiles;

create policy "admin membaca semua profil" on public.profiles
  for select to authenticated using ((select private.is_admin()));

create policy "admin mengubah profil" on public.profiles
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

drop function public.is_admin();
drop function public.is_active_user();

revoke execute on function public.handle_new_user() from public, anon, authenticated;
