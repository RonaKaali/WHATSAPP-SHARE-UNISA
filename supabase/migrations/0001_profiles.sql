-- Profil pengguna aplikasi (Admin / Staf CS), satu baris per auth.users.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  role text not null default 'cs' check (role in ('admin', 'cs')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Admin aktif? Dipakai oleh kebijakan RLS di semua tabel. security definer agar tidak rekursif.
create function public.is_admin()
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

-- Pengguna aktif (Admin atau Staf CS)?
create function public.is_active_user()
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

create policy "profil sendiri bisa dibaca" on public.profiles
  for select to authenticated using (id = auth.uid());

create policy "admin membaca semua profil" on public.profiles
  for select to authenticated using (public.is_admin());

create policy "admin mengubah profil" on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Profil dibuat otomatis saat user baru terdaftar. Peran diambil dari app_metadata
-- (hanya bisa diisi service role), default 'cs'.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', ''),
    case when new.raw_app_meta_data ->> 'role' = 'admin' then 'admin' else 'cs' end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
