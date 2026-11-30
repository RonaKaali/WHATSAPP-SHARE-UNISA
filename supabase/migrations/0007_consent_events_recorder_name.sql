-- Nama pencatat disimpan di riwayat Persetujuan saat dicatat:
-- Staf CS tidak bisa membaca profil pengguna lain, dan jejak tetap terbaca bila akun pencatat dihapus.
alter table public.consent_events add column recorded_by_name text not null default '';

update public.consent_events e
set recorded_by_name = coalesce(nullif(p.name, ''), p.email, '')
from public.profiles p
where p.id = e.recorded_by;

update public.consent_events set recorded_by_name = 'Sistem' where recorded_by is null;

create or replace function private.record_consent_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recorder_name text := 'Sistem';
begin
  if auth.uid() is not null then
    select coalesce(nullif(p.name, ''), p.email, '') into recorder_name
    from public.profiles p where p.id = auth.uid();
    recorder_name := coalesce(recorder_name, '');
  end if;

  if tg_op = 'INSERT' then
    if new.consent_status <> 'unknown' then
      insert into public.consent_events (contact_id, status, previous_status, consent_at, source, recorded_by, recorded_by_name)
      values (new.id, new.consent_status, null, new.consent_at, new.consent_source, auth.uid(), recorder_name);
    end if;
  elsif new.consent_status is distinct from old.consent_status
     or new.consent_at is distinct from old.consent_at
     or new.consent_source is distinct from old.consent_source then
    insert into public.consent_events (contact_id, status, previous_status, consent_at, source, recorded_by, recorded_by_name)
    values (new.id, new.consent_status, old.consent_status, new.consent_at, new.consent_source, auth.uid(), recorder_name);
  end if;
  return null;
end;
$$;

revoke execute on function private.record_consent_event() from public, anon, authenticated;
