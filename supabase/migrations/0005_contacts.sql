-- Fase 3: Program Studi, Kontak, Label, dan Persetujuan.
-- Lihat docs/database-schema.md untuk gambaran relasi dan aturan bisnisnya.

-- 0) Pembantu umum ------------------------------------------------------------------------------

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 1) Program Studi -------------------------------------------------------------------------------

create table public.study_programs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120 and name = btrim(name)),
  level text not null check (level in ('D3', 'D4', 'S1', 'S2', 'S3', 'Profesi')),
  faculty text not null default '' check (char_length(faculty) <= 120),
  -- Dipakai AI di fase Knowledge Base; dibiarkan kosong sampai saat itu.
  ai_description text not null default '' check (char_length(ai_description) <= 4000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index study_programs_name_level_key on public.study_programs (lower(name), level);

create trigger touch_updated_at before update on public.study_programs
  for each row execute function private.touch_updated_at();

alter table public.study_programs enable row level security;
revoke all on public.study_programs from anon;
-- Program Studi tidak dihapus; dinonaktifkan agar Kontak lama tetap menunjuknya.
revoke delete, truncate on public.study_programs from authenticated;

create policy "pengguna aktif membaca program studi" on public.study_programs
  for select to authenticated using ((select private.is_active_user()));
create policy "admin menambah program studi" on public.study_programs
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin mengubah program studi" on public.study_programs
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- 2) Label ---------------------------------------------------------------------------------------

create table public.labels (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40 and name = btrim(name)),
  created_at timestamptz not null default now()
);
create unique index labels_name_key on public.labels (lower(name));

alter table public.labels enable row level security;
revoke all on public.labels from anon;
revoke truncate on public.labels from authenticated;

create policy "pengguna aktif membaca label" on public.labels
  for select to authenticated using ((select private.is_active_user()));
create policy "admin menambah label" on public.labels
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin mengubah label" on public.labels
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin menghapus label" on public.labels
  for delete to authenticated using ((select private.is_admin()));

-- 3) Kontak --------------------------------------------------------------------------------------

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  -- E.164 seluler Indonesia: +62, lalu 8 dan 8–11 digit (sama dengan src/domain/phone.ts).
  phone_e164 text not null unique check (phone_e164 ~ '^\+628[0-9]{8,11}$'),
  name text not null default '' check (char_length(name) <= 120),
  contact_type text not null default 'unknown'
    check (contact_type in ('calon_mahasiswa', 'mahasiswa_baru', 'unknown')),
  study_program_id uuid references public.study_programs (id) on delete restrict,
  cohort_year smallint check (cohort_year between 2000 and 2100),
  source text not null default 'manual' check (source in ('import', 'manual', 'inbound')),
  consent_status text not null default 'unknown' check (consent_status in ('opted_in', 'opted_out', 'unknown')),
  consent_at timestamptz,
  consent_source text check (char_length(consent_source) <= 200),
  last_inbound_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Setuju wajib bertanggal dan bersumber; Berhenti Berlangganan bertanggal; Belum ada data kosong.
  constraint contacts_consent_complete check (
    case consent_status
      when 'opted_in' then consent_at is not null and coalesce(btrim(consent_source), '') <> ''
      when 'opted_out' then consent_at is not null
      else consent_at is null and consent_source is null
    end
  )
);
create index contacts_study_program_id_idx on public.contacts (study_program_id);
create index contacts_created_at_idx on public.contacts (created_at desc, id);

create trigger touch_updated_at before update on public.contacts
  for each row execute function private.touch_updated_at();

alter table public.contacts enable row level security;
revoke all on public.contacts from anon, authenticated;
-- Sumber Kontak dan waktu pesan masuk terakhir hanya diisi sistem (impor, webhook).
-- Menghapus Kontak baru tersedia di fase Penghapusan Data Kontak.
grant select on public.contacts to authenticated;
grant insert (phone_e164, name, contact_type, study_program_id, cohort_year, consent_status, consent_at, consent_source)
  on public.contacts to authenticated;
grant update (phone_e164, name, contact_type, study_program_id, cohort_year, consent_status, consent_at, consent_source)
  on public.contacts to authenticated;

create policy "pengguna aktif membaca kontak" on public.contacts
  for select to authenticated using ((select private.is_active_user()));
create policy "pengguna aktif menambah kontak" on public.contacts
  for insert to authenticated with check ((select private.is_active_user()));
create policy "pengguna aktif mengubah kontak" on public.contacts
  for update to authenticated using ((select private.is_active_user())) with check ((select private.is_active_user()));

-- 4) Label pada Kontak ---------------------------------------------------------------------------

create table public.contact_labels (
  contact_id uuid not null references public.contacts (id) on delete cascade,
  label_id uuid not null references public.labels (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (contact_id, label_id)
);
create index contact_labels_label_id_idx on public.contact_labels (label_id);

alter table public.contact_labels enable row level security;
revoke all on public.contact_labels from anon, authenticated;
grant select, insert, delete on public.contact_labels to authenticated;

create policy "pengguna aktif membaca label kontak" on public.contact_labels
  for select to authenticated using ((select private.is_active_user()));
create policy "pengguna aktif menempel label" on public.contact_labels
  for insert to authenticated with check ((select private.is_active_user()));
create policy "pengguna aktif melepas label" on public.contact_labels
  for delete to authenticated using ((select private.is_active_user()));

-- 5) Riwayat Persetujuan -------------------------------------------------------------------------

create table public.consent_events (
  id bigint generated always as identity primary key,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  status text not null check (status in ('opted_in', 'opted_out', 'unknown')),
  previous_status text check (previous_status in ('opted_in', 'opted_out', 'unknown')),
  consent_at timestamptz,
  source text,
  -- null = dicatat sistem (impor, webhook, Kata Kunci Berhenti).
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index consent_events_contact_id_idx on public.consent_events (contact_id, id);
create index consent_events_recorded_by_idx on public.consent_events (recorded_by);

alter table public.consent_events enable row level security;
revoke all on public.consent_events from anon, authenticated;
grant select on public.consent_events to authenticated;

create policy "pengguna aktif membaca riwayat persetujuan" on public.consent_events
  for select to authenticated using ((select private.is_active_user()));

-- 6) Aturan Kontak & Persetujuan -----------------------------------------------------------------

create function private.guard_contact_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Tanpa auth.uid() berarti sistem (service role): impor, webhook, Kata Kunci Berhenti.
  caller_is_admin boolean := auth.uid() is null or private.is_admin();
begin
  if new.study_program_id is not null
     and (tg_op = 'INSERT' or new.study_program_id is distinct from old.study_program_id)
     and not exists (select 1 from public.study_programs where id = new.study_program_id and is_active) then
    raise exception 'Program Studi itu sudah nonaktif atau tidak ada. Pilih Program Studi lain.'
      using errcode = 'P0001';
  end if;

  new.consent_source := nullif(btrim(new.consent_source), '');

  if tg_op = 'UPDATE'
     and new.consent_status is not distinct from old.consent_status
     and new.consent_at is not distinct from old.consent_at
     and new.consent_source is not distinct from old.consent_source then
    return new;
  end if;

  if new.consent_status = 'opted_out' and new.consent_at is null then
    new.consent_at := now();
  end if;

  if new.consent_at > now() + interval '5 minutes' then
    raise exception 'Tanggal Persetujuan tidak boleh di masa depan.' using errcode = 'P0001';
  end if;

  if tg_op = 'UPDATE' and old.consent_status = 'opted_out' and new.consent_status <> 'opted_out' then
    if not caller_is_admin then
      raise exception 'Hanya Admin yang bisa mengubah status Berhenti Berlangganan.' using errcode = 'P0001';
    end if;
    if new.consent_status <> 'opted_in' then
      raise exception 'Berhenti Berlangganan hanya bisa diubah menjadi Setuju, dengan tanggal dan sumber izin.'
        using errcode = 'P0001';
    end if;
  end if;

  if new.consent_status = 'opted_in' and not caller_is_admin then
    raise exception 'Hanya Admin yang bisa mencatat Persetujuan Setuju.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger guard_contact_change
  before insert or update on public.contacts
  for each row execute function private.guard_contact_change();

create function private.record_consent_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.consent_status <> 'unknown' then
      insert into public.consent_events (contact_id, status, previous_status, consent_at, source, recorded_by)
      values (new.id, new.consent_status, null, new.consent_at, new.consent_source, auth.uid());
    end if;
  elsif new.consent_status is distinct from old.consent_status
     or new.consent_at is distinct from old.consent_at
     or new.consent_source is distinct from old.consent_source then
    insert into public.consent_events (contact_id, status, previous_status, consent_at, source, recorded_by)
    values (new.id, new.consent_status, old.consent_status, new.consent_at, new.consent_source, auth.uid());
  end if;
  return null;
end;
$$;

create trigger record_consent_event
  after insert or update on public.contacts
  for each row execute function private.record_consent_event();

-- 7) Pencarian Kontak ----------------------------------------------------------------------------
-- security invoker: RLS tetap berlaku, jadi hasilnya sama dengan yang boleh dibaca pemanggil.

create function public.search_contacts(
  p_query text default '',
  p_contact_type text default null,
  p_study_program_id uuid default null,
  p_cohort_year integer default null,
  p_label_id uuid default null,
  p_consent_status text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid,
  phone_e164 text,
  name text,
  contact_type text,
  study_program_id uuid,
  study_program_name text,
  study_program_level text,
  cohort_year smallint,
  consent_status text,
  consent_at timestamptz,
  created_at timestamptz,
  label_ids uuid[],
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with term as (
    select
      nullif(btrim(coalesce(p_query, '')), '') as q,
      regexp_replace(coalesce(p_query, ''), '\D', '', 'g') as digits
  ),
  pattern as (
    select
      q,
      '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%' as name_like,
      -- Hanya kata kunci berbentuk nomor yang dicari di nomor; 0812… dicari sebagai 62812…;
      -- minimal 4 digit agar tidak cocok ke semua nomor.
      case
        when q is null or q !~ '^[0-9+()\s.-]+$' or length(digits) < 4 then null
        when digits like '0%' then '%62' || substr(digits, 2) || '%'
        else '%' || digits || '%'
      end as phone_like
    from term
  )
  select
    c.id,
    c.phone_e164,
    c.name,
    c.contact_type,
    c.study_program_id,
    sp.name,
    sp.level,
    c.cohort_year,
    c.consent_status,
    c.consent_at,
    c.created_at,
    array(select cl.label_id from public.contact_labels cl where cl.contact_id = c.id order by cl.created_at),
    count(*) over ()
  from public.contacts c
  cross join pattern p
  left join public.study_programs sp on sp.id = c.study_program_id
  where (p.q is null or c.name ilike p.name_like or (p.phone_like is not null and substr(c.phone_e164, 2) like p.phone_like))
    and (p_contact_type is null or c.contact_type = p_contact_type)
    and (p_study_program_id is null or c.study_program_id = p_study_program_id)
    and (p_cohort_year is null or c.cohort_year = p_cohort_year)
    and (p_consent_status is null or c.consent_status = p_consent_status)
    and (p_label_id is null or exists (
      select 1 from public.contact_labels cl where cl.contact_id = c.id and cl.label_id = p_label_id
    ))
  order by c.created_at desc, c.id
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke execute on function public.search_contacts(text, text, uuid, integer, uuid, text, integer, integer) from public, anon;
grant execute on function public.search_contacts(text, text, uuid, integer, uuid, text, integer, integer) to authenticated;

revoke execute on function private.touch_updated_at() from public, anon, authenticated;
revoke execute on function private.guard_contact_change() from public, anon, authenticated;
revoke execute on function private.record_consent_event() from public, anon, authenticated;
