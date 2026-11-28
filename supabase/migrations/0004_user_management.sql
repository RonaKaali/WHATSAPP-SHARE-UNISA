-- Fase 2: manajemen pengguna & peran.

-- 1) Email disalin ke profil agar Admin bisa melihatnya (auth.users tidak terbaca lewat API).
alter table public.profiles add column email text not null default '';
update public.profiles p set email = coalesce(u.email, '') from auth.users u where u.id = p.id;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, role, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''), 'cs', coalesce(new.email, ''));
  return new;
end;
$$;

create function private.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.sync_profile_email();

-- 2) Kolom yang boleh diubah lewat API hanya nama, peran, dan status (sesuai RLS: hanya Admin).
revoke update on public.profiles from authenticated, anon;
grant update (name, role, is_active) on public.profiles to authenticated;

-- 3) Audit log: hanya diisi trigger, hanya dibaca Admin. Tanpa data pribadi di kolom note.
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
create policy "admin membaca audit log" on public.audit_log
  for select to authenticated using ((select private.is_admin()));
create index audit_log_entity_idx on public.audit_log (entity_type, entity_id, created_at desc);

-- 4) Aturan perubahan peran & status.
create function private.guard_profile_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is not distinct from old.role and new.is_active is not distinct from old.is_active then
    return new;
  end if;

  if auth.uid() is not null and auth.uid() = old.id then
    raise exception 'Anda tidak bisa mengubah peran atau status akun Anda sendiri.'
      using errcode = 'P0001';
  end if;

  if old.role = 'admin' and old.is_active and not (new.role = 'admin' and new.is_active) then
    -- Kunci baris Admin aktif agar dua perubahan bersamaan tidak menghabiskan Admin.
    perform 1 from public.profiles where role = 'admin' and is_active for update;
    if not exists (
      select 1 from public.profiles where role = 'admin' and is_active and id <> old.id
    ) then
      raise exception 'Harus ada minimal satu Admin aktif.' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger guard_profile_change
  before update on public.profiles
  for each row execute function private.guard_profile_change();

create function private.audit_profile_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    insert into public.audit_log (actor_id, action, entity_type, entity_id, note)
    values (auth.uid(), 'role_changed', 'profile', new.id, old.role || ' → ' || new.role);
  end if;
  if new.is_active is distinct from old.is_active then
    insert into public.audit_log (actor_id, action, entity_type, entity_id, note)
    values (auth.uid(), case when new.is_active then 'activated' else 'deactivated' end, 'profile', new.id, '');
  end if;
  return new;
end;
$$;

create trigger audit_profile_change
  after update on public.profiles
  for each row execute function private.audit_profile_change();

revoke execute on function private.sync_profile_email() from public, anon, authenticated;
revoke execute on function private.guard_profile_change() from public, anon, authenticated;
revoke execute on function private.audit_profile_change() from public, anon, authenticated;
