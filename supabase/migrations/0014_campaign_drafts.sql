-- Fase 9: Kampanye — Susun & Uji.
-- 1) ai_settings (satu baris; dipakai Fase 9 untuk Kata Kunci Berhenti & batas harian, UI di Fase 11)
-- 2) campaigns & campaign_recipients
-- 3) Evaluasi Filter Audiens + aturan Persetujuan
-- 4) Kampanye terkunci setelah mulai
-- 5) Kata Kunci Berhenti pada pesan masuk

-- 1) Pengaturan -----------------------------------------------------------------------------------

create table public.ai_settings (
  id boolean primary key default true check (id),
  style_instructions text not null default '',
  model text not null default '',
  auto_reply_enabled boolean not null default false,
  confidence_threshold numeric(3, 2) not null default 0.6 check (confidence_threshold between 0 and 1),
  registration_url text check (registration_url is null or registration_url ~ '^https://'),
  stop_keywords text[] not null default array['STOP', 'BERHENTI'],
  stop_confirmation_text text not null default
    'Baik, nomor Anda sudah kami keluarkan dari daftar promosi UNISA. Anda tetap bisa menghubungi kami lewat nomor ini kapan saja.'
    check (char_length(stop_confirmation_text) between 1 and 1000),
  debounce_seconds integer not null default 8 check (debounce_seconds between 0 and 120),
  attribution_days integer not null default 7 check (attribution_days between 1 and 90),
  send_rate_per_minute integer not null default 60 check (send_rate_per_minute between 1 and 1000),
  daily_recipient_warning integer not null default 250 check (daily_recipient_warning >= 1),
  updated_at timestamptz not null default now()
);
insert into public.ai_settings (id) values (true);
create trigger touch_updated_at before update on public.ai_settings
  for each row execute function private.touch_updated_at();

alter table public.ai_settings enable row level security;
revoke all on public.ai_settings from anon, authenticated;
grant select on public.ai_settings to authenticated;
grant update (style_instructions, model, auto_reply_enabled, confidence_threshold, registration_url, stop_keywords,
  stop_confirmation_text, debounce_seconds, attribution_days, send_rate_per_minute, daily_recipient_warning)
  on public.ai_settings to authenticated;
create policy "pengguna aktif membaca pengaturan" on public.ai_settings
  for select to authenticated using ((select private.is_active_user()));
create policy "admin mengubah pengaturan" on public.ai_settings
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- 2) Kampanye -------------------------------------------------------------------------------------

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120 and name = btrim(name)),
  kind text not null check (kind in ('promosi', 'informasi')),
  -- Kosong selama draft; Template yang dihapus dari Kirimdev tetap tersimpan (available = false).
  template_id uuid references public.templates (id) on delete restrict,
  -- [{ "source": "name" | "study_program" | "cohort_year" | "fixed", "value": "...", "fallback": "..." }, ...] per {{n}}
  variable_mapping jsonb not null default '[]'::jsonb check (jsonb_typeof(variable_mapping) = 'array'),
  ai_brief text not null default '' check (char_length(ai_brief) <= 4000),
  -- { contact_types: [], study_program_ids: [], cohort_years: [], label_ids: [], contact_ids: [] }
  audience_filter jsonb not null default '{}'::jsonb check (jsonb_typeof(audience_filter) = 'object'),
  test_numbers text[] not null default '{}' check (cardinality(test_numbers) <= 5),
  scheduled_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'running', 'paused', 'completed', 'cancelled')),
  paused_reason text,
  stats jsonb,
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index campaigns_status_idx on public.campaigns (status, updated_at desc);
create trigger touch_updated_at before update on public.campaigns
  for each row execute function private.touch_updated_at();

alter table public.campaigns enable row level security;
revoke all on public.campaigns from anon, authenticated;
grant select, insert, delete on public.campaigns to authenticated;
grant update (name, kind, template_id, variable_mapping, ai_brief, audience_filter, test_numbers) on public.campaigns to authenticated;
create policy "admin membaca kampanye" on public.campaigns
  for select to authenticated using ((select private.is_admin()));
create policy "admin membuat kampanye" on public.campaigns
  for insert to authenticated with check ((select private.is_admin()) and status = 'draft');
create policy "admin mengubah kampanye" on public.campaigns
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin menghapus draft kampanye" on public.campaigns
  for delete to authenticated using ((select private.is_admin()) and status = 'draft');

create table public.campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Penghapusan Data Kontak (Fase 8) ikut menghapus baris ini; statistik akhir tersimpan di campaigns.stats.
  contact_id uuid not null references public.contacts (id) on delete cascade,
  resolved_params jsonb not null default '[]'::jsonb,
  idempotency_key uuid not null default gen_random_uuid(),
  wamid text unique,
  status text not null default 'pending' check (status in ('pending', 'queued', 'sent', 'delivered', 'read', 'failed', 'skipped')),
  error_code text,
  error_message text,
  retryable boolean not null default false,
  queued_at timestamptz,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  failed_at timestamptz,
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  unique (campaign_id, contact_id)
);
create index campaign_recipients_status_idx on public.campaign_recipients (campaign_id, status);
create index campaign_recipients_contact_idx on public.campaign_recipients (contact_id);

alter table public.campaign_recipients enable row level security;
revoke all on public.campaign_recipients from anon, authenticated;
grant select on public.campaign_recipients to authenticated;
create policy "admin membaca penerima kampanye" on public.campaign_recipients
  for select to authenticated using ((select private.is_admin()));

-- 3) Filter Audiens -------------------------------------------------------------------------------

/**
 * Kontak yang cocok dengan Filter Audiens: AND antar kriteria, OR di dalam satu kriteria.
 * Kriteria kosong diabaikan. Belum menerapkan aturan Persetujuan.
 */
create function private.audience_contacts(p_filter jsonb)
returns table (id uuid, name text, phone_e164 text, contact_type text, study_program_id uuid, cohort_year integer, consent_status text)
language sql
stable
security invoker
set search_path = ''
as $$
  with f as (
    select
      array(select jsonb_array_elements_text(coalesce(p_filter -> 'contact_types', '[]'::jsonb))) as types,
      array(select jsonb_array_elements_text(coalesce(p_filter -> 'study_program_ids', '[]'::jsonb))::uuid) as programs,
      array(select jsonb_array_elements_text(coalesce(p_filter -> 'cohort_years', '[]'::jsonb))::integer) as years,
      array(select jsonb_array_elements_text(coalesce(p_filter -> 'label_ids', '[]'::jsonb))::uuid) as labels,
      array(select jsonb_array_elements_text(coalesce(p_filter -> 'contact_ids', '[]'::jsonb))::uuid) as ids
  )
  select c.id, c.name, c.phone_e164, c.contact_type, c.study_program_id, c.cohort_year, c.consent_status
  from public.contacts c, f
  where (cardinality(f.types) = 0 or c.contact_type = any (f.types))
    and (cardinality(f.programs) = 0 or c.study_program_id = any (f.programs))
    and (cardinality(f.years) = 0 or c.cohort_year = any (f.years))
    and (cardinality(f.labels) = 0 or exists (
          select 1 from public.contact_labels cl where cl.contact_id = c.id and cl.label_id = any (f.labels)))
    and (cardinality(f.ids) = 0 or c.id = any (f.ids));
$$;

/**
 * Alasan Kontak dikecualikan dari Kampanye, atau null bila boleh menerima.
 * Kampanye Promosi: hanya Setuju. Kampanye Informasi: semua kecuali Berhenti Berlangganan.
 */
create function private.campaign_exclusion(p_kind text, p_consent text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_consent = 'opted_out' then 'opted_out'
    when p_kind = 'promosi' and p_consent <> 'opted_in' then 'no_consent'
    else null
  end;
$$;

/** Ringkasan audiens untuk penyusun Kampanye: jumlah cocok, penerima, dikecualikan per alasan, dan contoh. */
create function public.campaign_audience_preview(p_kind text, p_filter jsonb, p_sample_limit integer default 5)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not (select private.is_admin()) then
    raise exception 'Hanya Admin yang bisa menyusun Kampanye.' using errcode = '42501';
  end if;
  if p_kind not in ('promosi', 'informasi') then
    raise exception 'Jenis Kampanye tidak valid.' using errcode = '22023';
  end if;

  with aud as (
    select x.*, private.campaign_exclusion(p_kind, x.consent_status) as excluded
    from private.audience_contacts(p_filter) x
  )
  select jsonb_build_object(
    'matched', (select count(*) from aud),
    'eligible', (select count(*) from aud where excluded is null),
    'excluded', jsonb_build_object(
      'opted_out', (select count(*) from aud where excluded = 'opted_out'),
      'no_consent', (select count(*) from aud where excluded = 'no_consent')
    ),
    -- Kontak contoh untuk pratinjau: yang punya nama lebih dulu.
    'sample', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'phone_e164', s.phone_e164, 'contact_type', s.contact_type,
               'cohort_year', s.cohort_year, 'study_program', s.study_program) order by s.ord)
      from (
        select aud.id, aud.name, aud.phone_e164, aud.contact_type, aud.cohort_year,
               case when sp.id is null then null else sp.level || ' ' || sp.name end as study_program,
               row_number() over (order by (aud.name = ''), aud.name, aud.phone_e164) as ord
        from aud
        left join public.study_programs sp on sp.id = aud.study_program_id
        where aud.excluded is null
        order by ord
        limit greatest(0, least(p_sample_limit, 20))
      ) s
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function private.audience_contacts(jsonb) from public, anon, authenticated;
grant execute on function private.audience_contacts(jsonb) to authenticated, service_role;
revoke all on function public.campaign_audience_preview(text, jsonb, integer) from public, anon;
grant execute on function public.campaign_audience_preview(text, jsonb, integer) to authenticated;

-- 4) Kampanye terkunci setelah mulai --------------------------------------------------------------

create function private.guard_campaign_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status not in ('draft', 'scheduled') and (
       new.kind is distinct from old.kind
    or new.template_id is distinct from old.template_id
    or new.variable_mapping is distinct from old.variable_mapping
    or new.audience_filter is distinct from old.audience_filter) then
    raise exception 'Kampanye yang sudah mulai tidak bisa diubah Template, variabel, atau Filter Audiens-nya.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger guard_campaign_change before update on public.campaigns
  for each row execute function private.guard_campaign_change();

-- 5) Kata Kunci Berhenti --------------------------------------------------------------------------

alter table public.messages drop constraint messages_sender_check;
alter table public.messages add constraint messages_sender_check
  check (sender in ('contact', 'ai', 'staff', 'campaign', 'system'));

/**
 * Dipanggil setelah pesan masuk tersimpan. Bila isi pesan utuh (tanpa beda huruf besar/kecil dan spasi tepi)
 * sama dengan salah satu Kata Kunci Berhenti: Kontak jadi Berhenti Berlangganan (tercatat di consent_events
 * lewat trigger), lalu satu pesan konfirmasi diantrikan (job send_message). Aman dipanggil ulang.
 */
create function public.apply_stop_keyword(p_wamid text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_message record;
  v_settings record;
  v_text text;
  v_changed boolean := false;
  v_reply_id uuid;
begin
  select m.id, m.body, m.type, m.conversation_id, m.provider_timestamp, c.contact_id
    into v_message
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  where m.wamid = p_wamid and m.direction = 'inbound';
  if not found or v_message.type <> 'text' or v_message.body is null then
    return jsonb_build_object('status', 'not_keyword');
  end if;

  select stop_keywords, stop_confirmation_text into v_settings from public.ai_settings limit 1;
  v_text := upper(regexp_replace(v_message.body, '^[[:space:]]+|[[:space:]]+$', '', 'g'));
  if v_text = '' or not exists (
       select 1 from unnest(coalesce(v_settings.stop_keywords, array['STOP', 'BERHENTI'])) k
       where upper(btrim(k)) = v_text) then
    return jsonb_build_object('status', 'not_keyword');
  end if;

  update public.contacts
  set consent_status = 'opted_out',
      consent_at = least(coalesce(v_message.provider_timestamp, now()), now()),
      consent_source = 'Kata Kunci Berhenti'
  where id = v_message.contact_id and consent_status <> 'opted_out';
  v_changed := found;

  -- Satu konfirmasi per pesan Kata Kunci Berhenti, walau job diulang.
  select id into v_reply_id from public.messages
  where conversation_id = v_message.conversation_id and raw ->> 'stop_keyword_for' = p_wamid;
  if v_reply_id is null then
    insert into public.messages (conversation_id, direction, sender, type, body, status, idempotency_key, outbound_payload, raw)
    values (v_message.conversation_id, 'outbound', 'system', 'text', v_settings.stop_confirmation_text, 'pending',
            gen_random_uuid(), jsonb_build_object('text', v_settings.stop_confirmation_text),
            jsonb_build_object('stop_keyword_for', p_wamid))
    returning id into v_reply_id;
    insert into public.jobs (type, payload, dedupe_key)
    values ('send_message', jsonb_build_object('message_id', v_reply_id), 'send_message:' || v_reply_id)
    on conflict do nothing;
    update public.conversations set unanswered_since = null where id = v_message.conversation_id;
  end if;

  return jsonb_build_object('status', 'opted_out', 'changed', v_changed, 'reply_message_id', v_reply_id);
end;
$$;

revoke all on function public.apply_stop_keyword(text) from public, anon, authenticated;
grant execute on function public.apply_stop_keyword(text) to service_role;
