-- Pindahkan tabel dan fungsi dari `public` ke schema per bidang (dibuat di 0016).
-- Syarat: pengguna, kontak, pesan, kampanye, sistem sudah ada di Exposed schemas (Supabase → Data API).
--
-- `alter ... set schema` membawa serta indeks, constraint, foreign key, policy RLS, trigger, grant, dan
-- keanggotaan publikasi Realtime. Isi fungsi disimpan sebagai teks, jadi setiap fungsi yang menyebut
-- `public.<tabel>` ditulis ulang di bawah (isi sama persis, hanya nama schema yang berubah).

-- 1) Tabel ------------------------------------------------------------------------------------------
alter table public.profiles set schema pengguna;
alter table public.contacts set schema kontak;
alter table public.contact_labels set schema kontak;
alter table public.labels set schema kontak;
alter table public.consent_events set schema kontak;
alter table public.study_programs set schema kontak;
alter table public.whatsapp_accounts set schema pesan;
alter table public.conversations set schema pesan;
alter table public.messages set schema pesan;
alter table public.templates set schema pesan;
alter table public.campaigns set schema kampanye;
alter table public.campaign_recipients set schema kampanye;
alter table public.jobs set schema sistem;
alter table public.webhook_events set schema sistem;
alter table public.runner_heartbeats set schema sistem;
alter table public.audit_log set schema sistem;
alter table public.ai_settings set schema sistem;
-- Catatan migrasi milik scripts/migrate.ts (tidak ada di database baru yang dimigrasi skrip versi baru).
alter table if exists public._migrations set schema sistem;

-- 2) Fungsi API pindah ke schema bidangnya (grant ikut pindah) ----------------------------------------
alter function public.staff_names(p_ids uuid[]) set schema pengguna;
alter function public.search_contacts(p_query text, p_contact_type text, p_study_program_id uuid, p_cohort_year integer, p_label_id uuid, p_consent_status text, p_limit integer, p_offset integer) set schema kontak;
alter function public.import_contacts(p_rows jsonb, p_update_existing boolean) set schema kontak;
alter function public.delete_contact_permanently(p_contact_id uuid, p_confirm_phone text) set schema kontak;
alter function public.ingest_inbound_message(p_phone_number_id text, p_phone_e164 text, p_profile_name text, p_wamid text, p_type text, p_body text, p_raw jsonb, p_provider_timestamp timestamp with time zone) set schema pesan;
alter function public.claim_conversation(p_conversation_id uuid) set schema pesan;
alter function public.handover_to_staff(p_conversation_id uuid, p_reason text) set schema pesan;
alter function public.resolve_conversation(p_conversation_id uuid) set schema pesan;
alter function public.return_to_ai(p_conversation_id uuid) set schema pesan;
alter function public.queue_outbound_message(p_conversation_id uuid, p_type text, p_body text, p_payload jsonb) set schema pesan;
alter function public.prepare_resend(p_message_id uuid) set schema pesan;
alter function public.apply_message_status(p_wamid text, p_status text, p_error_code text) set schema pesan;
alter function public.apply_template_sync(p_account_id uuid, p_templates jsonb, p_synced_at timestamp with time zone) set schema pesan;
alter function public.apply_stop_keyword(p_wamid text) set schema pesan;
alter function public.campaign_audience_preview(p_kind text, p_filter jsonb, p_sample_limit integer) set schema kampanye;
alter function public.claim_jobs(p_limit integer, p_lock_seconds integer, p_types text[], p_now timestamp with time zone) set schema sistem;
alter function public.record_webhook_event(p_event_id text, p_event_type text, p_source text, p_payload jsonb) set schema sistem;
alter function public.handle_new_user() set schema private;

-- 3) Isi fungsi ditulis ulang dengan nama schema baru ------------------------------------------------
CREATE OR REPLACE FUNCTION private.audience_contacts(p_filter jsonb)
 RETURNS TABLE(id uuid, name text, phone_e164 text, contact_type text, study_program_id uuid, cohort_year integer, consent_status text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with f as (
    select
      array(select jsonb_array_elements_text(coalesce(p_filter -> 'contact_types', '[]'::jsonb))) as types,
      array(select jsonb_array_elements_text(coalesce(p_filter -> 'study_program_ids', '[]'::jsonb))::uuid) as programs,
      array(select jsonb_array_elements_text(coalesce(p_filter -> 'cohort_years', '[]'::jsonb))::integer) as years,
      array(select jsonb_array_elements_text(coalesce(p_filter -> 'label_ids', '[]'::jsonb))::uuid) as labels,
      array(select jsonb_array_elements_text(coalesce(p_filter -> 'contact_ids', '[]'::jsonb))::uuid) as ids
  )
  select c.id, c.name, c.phone_e164, c.contact_type, c.study_program_id, c.cohort_year, c.consent_status
  from kontak.contacts c, f
  where (cardinality(f.types) = 0 or c.contact_type = any (f.types))
    and (cardinality(f.programs) = 0 or c.study_program_id = any (f.programs))
    and (cardinality(f.years) = 0 or c.cohort_year = any (f.years))
    and (cardinality(f.labels) = 0 or exists (
          select 1 from kontak.contact_labels cl where cl.contact_id = c.id and cl.label_id = any (f.labels)))
    and (cardinality(f.ids) = 0 or c.id = any (f.ids));
$function$;

CREATE OR REPLACE FUNCTION private.audit_profile_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.role is distinct from old.role then
    insert into sistem.audit_log (actor_id, action, entity_type, entity_id, note)
    values (auth.uid(), 'role_changed', 'profile', new.id, old.role || ' → ' || new.role);
  end if;
  if new.is_active is distinct from old.is_active then
    insert into sistem.audit_log (actor_id, action, entity_type, entity_id, note)
    values (auth.uid(), case when new.is_active then 'activated' else 'deactivated' end, 'profile', new.id, '');
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.can_handle_conversation(p_conversation_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.is_admin()
      or (private.is_active_user() and exists (
            select 1 from pesan.conversations where id = p_conversation_id and assigned_to = auth.uid()));
$function$;

CREATE OR REPLACE FUNCTION private.guard_contact_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  -- Tanpa auth.uid() berarti sistem (service role): impor, webhook, Kata Kunci Berhenti.
  caller_is_admin boolean := auth.uid() is null or private.is_admin();
begin
  if new.study_program_id is not null
     and (tg_op = 'INSERT' or new.study_program_id is distinct from old.study_program_id)
     and not exists (select 1 from kontak.study_programs where id = new.study_program_id and is_active) then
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
$function$;

CREATE OR REPLACE FUNCTION private.guard_profile_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    perform 1 from pengguna.profiles where role = 'admin' and is_active for update;
    if not exists (
      select 1 from pengguna.profiles where role = 'admin' and is_active and id <> old.id
    ) then
      raise exception 'Harus ada minimal satu Admin aktif.' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.is_active_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from pengguna.profiles
    where id = auth.uid() and is_active
  );
$function$;

CREATE OR REPLACE FUNCTION private.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from pengguna.profiles
    where id = auth.uid() and role = 'admin' and is_active
  );
$function$;

CREATE OR REPLACE FUNCTION private.record_consent_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  recorder_name text := 'Sistem';
begin
  if auth.uid() is not null then
    select coalesce(nullif(p.name, ''), p.email, '') into recorder_name
    from pengguna.profiles p where p.id = auth.uid();
    recorder_name := coalesce(recorder_name, '');
  end if;

  if tg_op = 'INSERT' then
    if new.consent_status <> 'unknown' then
      insert into kontak.consent_events (contact_id, status, previous_status, consent_at, source, recorded_by, recorded_by_name)
      values (new.id, new.consent_status, null, new.consent_at, new.consent_source, auth.uid(), recorder_name);
    end if;
  elsif new.consent_status is distinct from old.consent_status
     or new.consent_at is distinct from old.consent_at
     or new.consent_source is distinct from old.consent_source then
    insert into kontak.consent_events (contact_id, status, previous_status, consent_at, source, recorded_by, recorded_by_name)
    values (new.id, new.consent_status, old.consent_status, new.consent_at, new.consent_source, auth.uid(), recorder_name);
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.release_conversations_of_inactive_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if old.is_active and not new.is_active then
    update pesan.conversations
    set assigned_to = null, unanswered_since = coalesce(unanswered_since, now())
    where assigned_to = new.id and status = 'open';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.sync_profile_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update pengguna.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION pesan.apply_message_status(p_wamid text, p_status text, p_error_code text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
  v_current text;
  v_next text;
  v_rank_current int;
  v_rank_new int;
begin
  select id, status into v_id, v_current from pesan.messages where wamid = p_wamid for update;
  if v_id is null then
    return false;
  end if;
  if p_status not in ('sent', 'delivered', 'read', 'failed') then
    return true;
  end if;
  v_rank_current := case v_current when 'pending' then 0 when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 else null end;
  v_rank_new := case p_status when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 else null end;

  if v_current is null then
    v_next := p_status;
  elsif p_status = 'failed' then
    v_next := case when v_current in ('delivered', 'read') then v_current else 'failed' end;
  elsif v_current = 'failed' then
    v_next := case when p_status in ('delivered', 'read') then p_status else 'failed' end;
  elsif v_rank_new > v_rank_current then
    v_next := p_status;
  else
    v_next := v_current;
  end if;

  if v_next is distinct from v_current then
    update pesan.messages
    set status = v_next,
        error_code = case when v_next = 'failed' then coalesce(p_error_code, error_code) else null end
    where id = v_id;
  end if;
  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION pesan.apply_stop_keyword(p_wamid text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_message record;
  v_settings record;
  v_text text;
  v_changed boolean := false;
  v_reply_id uuid;
begin
  select m.id, m.body, m.type, m.conversation_id, m.provider_timestamp, c.contact_id
    into v_message
  from pesan.messages m
  join pesan.conversations c on c.id = m.conversation_id
  where m.wamid = p_wamid and m.direction = 'inbound';
  if not found or v_message.type <> 'text' or v_message.body is null then
    return jsonb_build_object('status', 'not_keyword');
  end if;

  select stop_keywords, stop_confirmation_text into v_settings from sistem.ai_settings limit 1;
  v_text := upper(regexp_replace(v_message.body, '^[[:space:]]+|[[:space:]]+$', '', 'g'));
  if v_text = '' or not exists (
       select 1 from unnest(coalesce(v_settings.stop_keywords, array['STOP', 'BERHENTI'])) k
       where upper(btrim(k)) = v_text) then
    return jsonb_build_object('status', 'not_keyword');
  end if;

  update kontak.contacts
  set consent_status = 'opted_out',
      consent_at = least(coalesce(v_message.provider_timestamp, now()), now()),
      consent_source = 'Kata Kunci Berhenti'
  where id = v_message.contact_id and consent_status <> 'opted_out';
  v_changed := found;

  -- Satu konfirmasi per pesan Kata Kunci Berhenti, walau job diulang.
  select id into v_reply_id from pesan.messages
  where conversation_id = v_message.conversation_id and raw ->> 'stop_keyword_for' = p_wamid;
  if v_reply_id is null then
    insert into pesan.messages (conversation_id, direction, sender, type, body, status, idempotency_key, outbound_payload, raw)
    values (v_message.conversation_id, 'outbound', 'system', 'text', v_settings.stop_confirmation_text, 'pending',
            gen_random_uuid(), jsonb_build_object('text', v_settings.stop_confirmation_text),
            jsonb_build_object('stop_keyword_for', p_wamid))
    returning id into v_reply_id;
    insert into sistem.jobs (type, payload, dedupe_key)
    values ('send_message', jsonb_build_object('message_id', v_reply_id), 'send_message:' || v_reply_id)
    on conflict do nothing;
    update pesan.conversations set unanswered_since = null where id = v_message.conversation_id;
  end if;

  return jsonb_build_object('status', 'opted_out', 'changed', v_changed, 'reply_message_id', v_reply_id);
end;
$function$;

CREATE OR REPLACE FUNCTION pesan.apply_template_sync(p_account_id uuid, p_templates jsonb, p_synced_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  insert into pesan.templates (whatsapp_account_id, name, language, category, status, components, body_text, variable_count, available, synced_at)
  select p_account_id, t ->> 'name', t ->> 'language', t ->> 'category', t ->> 'status', t -> 'components',
         t ->> 'body_text', (t ->> 'variable_count')::integer, (t ->> 'available')::boolean, p_synced_at
  from jsonb_array_elements(p_templates) t
  on conflict (whatsapp_account_id, name, language) do update
    set category = excluded.category,
        status = excluded.status,
        components = excluded.components,
        body_text = excluded.body_text,
        variable_count = excluded.variable_count,
        available = excluded.available,
        synced_at = excluded.synced_at;

  update pesan.templates t
  set available = false, synced_at = p_synced_at
  where t.whatsapp_account_id = p_account_id
    and not exists (
      select 1 from jsonb_array_elements(p_templates) r
      where r ->> 'name' = t.name and r ->> 'language' = t.language
    );
end;
$function$;

CREATE OR REPLACE FUNCTION kampanye.campaign_audience_preview(p_kind text, p_filter jsonb, p_sample_limit integer DEFAULT 5)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
        left join kontak.study_programs sp on sp.id = aud.study_program_id
        where aud.excluded is null
        order by ord
        limit greatest(0, least(p_sample_limit, 20))
      ) s
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION pesan.claim_conversation(p_conversation_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_owner text;
begin
  if not private.is_active_user() then
    raise exception 'Akun tidak aktif.' using errcode = '42501';
  end if;
  update pesan.conversations
  set assigned_to = auth.uid(), mode = 'human', status = 'open'
  where id = p_conversation_id and assigned_to is null;
  if found then
    return;
  end if;
  select coalesce(nullif(p.name, ''), p.email) into v_owner
  from pesan.conversations c left join pengguna.profiles p on p.id = c.assigned_to
  where c.id = p_conversation_id;
  if not found then
    raise exception 'Percakapan tidak ditemukan.' using errcode = 'P0002';
  end if;
  raise exception 'Percakapan ini sudah diambil %.', coalesce(v_owner, 'staf lain') using errcode = 'P0001';
end;
$function$;

CREATE OR REPLACE FUNCTION sistem.claim_jobs(p_limit integer, p_lock_seconds integer, p_types text[] DEFAULT NULL::text[], p_now timestamp with time zone DEFAULT now())
 RETURNS SETOF sistem.jobs
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  update sistem.jobs j
  set status = 'running',
      attempts = j.attempts + 1,
      locked_until = p_now + make_interval(secs => p_lock_seconds)
  where j.id in (
    select id from sistem.jobs
    where ((status = 'pending' and run_at <= p_now) or (status = 'running' and locked_until < p_now))
      and (p_types is null or type = any (p_types))
    order by run_at, id
    limit least(greatest(p_limit, 1), 50)
    for update skip locked
  )
  returning j.*;
$function$;

CREATE OR REPLACE FUNCTION kontak.delete_contact_permanently(p_contact_id uuid, p_confirm_phone text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_phone text;
  v_pattern text;
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa menghapus Kontak.' using errcode = '42501';
  end if;

  select phone_e164 into v_phone from kontak.contacts where id = p_contact_id for update;
  if v_phone is null then
    raise exception 'Kontak tidak ditemukan.' using errcode = 'P0002';
  end if;
  if p_confirm_phone is distinct from v_phone then
    raise exception 'Nomor konfirmasi tidak cocok.' using errcode = '22023';
  end if;

  -- Nomor di payload Meta ditulis sebagai string digit tanpa "+" (wa_id, from, recipient_id).
  -- Tanda kutip mencegah ikut terhapusnya nomor lain yang diawali digit yang sama.
  v_pattern := '%"' || substr(v_phone, 2) || '"%';
  with removed as (
    delete from sistem.webhook_events where payload::text like v_pattern returning id
  )
  delete from sistem.jobs where payload ->> 'webhook_event_id' in (select id::text from removed);

  delete from kontak.contacts where id = p_contact_id;

  -- Tanpa nomor atau nama: hanya siapa, kapan, dan ID Kontak yang sudah tidak ada.
  insert into sistem.audit_log (actor_id, action, entity_type, entity_id, note)
  values (auth.uid(), 'contact_deleted', 'contact', p_contact_id, '');
end;
$function$;

CREATE OR REPLACE FUNCTION private.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into pengguna.profiles (id, name, role, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''), 'cs', coalesce(new.email, ''));
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION pesan.handover_to_staff(p_conversation_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa mengalihkan Percakapan.' using errcode = '42501';
  end if;
  update pesan.conversations
  set mode = 'human', assigned_to = null, status = 'open',
      handover_reason = left(nullif(btrim(p_reason), ''), 200),
      unanswered_since = coalesce(unanswered_since, now())
  where id = p_conversation_id;
end;
$function$;

CREATE OR REPLACE FUNCTION kontak.import_contacts(p_rows jsonb, p_update_existing boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r jsonb;
  v_contact kontak.contacts%rowtype;
  v_id uuid;
  v_label text;
  v_label_id uuid;
  v_inserted integer;
  v_status text;
  v_created integer := 0;
  v_updated integer := 0;
  v_skipped integer := 0;
  v_labels_created integer := 0;
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa mengimpor Kontak.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'Data impor harus berupa daftar berisi maksimal 5000 baris.' using errcode = '22023';
  end if;

  for r in select value from jsonb_array_elements(p_rows) loop
    v_status := nullif(r ->> 'consent_status', '');

    select * into v_contact from kontak.contacts where phone_e164 = r ->> 'phone_e164' for update;

    if found then
      if not coalesce(p_update_existing, false) then
        v_skipped := v_skipped + 1;
        continue;
      end if;
      -- Kolom kosong di file tidak mengosongkan data lama. Persetujuan hanya diubah bila statusnya berbeda,
      -- agar impor ulang tidak membuat riwayat Persetujuan palsu.
      update kontak.contacts c set
        name = coalesce(nullif(r ->> 'name', ''), c.name),
        contact_type = coalesce(nullif(r ->> 'contact_type', ''), c.contact_type),
        study_program_id = coalesce((r ->> 'study_program_id')::uuid, c.study_program_id),
        cohort_year = coalesce((r ->> 'cohort_year')::smallint, c.cohort_year),
        consent_status = case when v_status is not null and v_status <> c.consent_status then v_status else c.consent_status end,
        consent_at = case when v_status is not null and v_status <> c.consent_status then (r ->> 'consent_at')::timestamptz else c.consent_at end,
        consent_source = case when v_status is not null and v_status <> c.consent_status then r ->> 'consent_source' else c.consent_source end
      where c.id = v_contact.id;
      v_id := v_contact.id;
      v_updated := v_updated + 1;
    else
      insert into kontak.contacts
        (phone_e164, name, contact_type, study_program_id, cohort_year, source, consent_status, consent_at, consent_source)
      values (
        r ->> 'phone_e164',
        coalesce(r ->> 'name', ''),
        coalesce(nullif(r ->> 'contact_type', ''), 'unknown'),
        (r ->> 'study_program_id')::uuid,
        (r ->> 'cohort_year')::smallint,
        'import',
        coalesce(v_status, 'unknown'),
        case when v_status is null then null else (r ->> 'consent_at')::timestamptz end,
        case when v_status is null then null else r ->> 'consent_source' end
      )
      returning id into v_id;
      v_created := v_created + 1;
    end if;

    for v_label in select btrim(value) from jsonb_array_elements_text(coalesce(r -> 'labels', '[]'::jsonb)) loop
      continue when v_label = '';
      insert into kontak.labels (name) values (v_label) on conflict ((lower(name))) do nothing;
      get diagnostics v_inserted = row_count;
      v_labels_created := v_labels_created + v_inserted;
      select id into v_label_id from kontak.labels where lower(name) = lower(v_label);
      insert into kontak.contact_labels (contact_id, label_id) values (v_id, v_label_id) on conflict do nothing;
    end loop;
  end loop;

  return jsonb_build_object(
    'created', v_created,
    'updated', v_updated,
    'skipped', v_skipped,
    'labels_created', v_labels_created
  );
end;
$function$;

CREATE OR REPLACE FUNCTION pesan.ingest_inbound_message(p_phone_number_id text, p_phone_e164 text, p_profile_name text, p_wamid text, p_type text, p_body text, p_raw jsonb, p_provider_timestamp timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_account_id uuid;
  v_contact_id uuid;
  v_conversation_id uuid;
  v_message_id uuid;
begin
  select id into v_account_id from pesan.whatsapp_accounts where phone_number_id = p_phone_number_id;
  if v_account_id is null then
    return jsonb_build_object('status', 'unknown_account');
  end if;

  insert into kontak.contacts (phone_e164, name, source, last_inbound_at)
  values (p_phone_e164, left(coalesce(btrim(p_profile_name), ''), 120), 'inbound', p_provider_timestamp)
  on conflict (phone_e164) do update
    set last_inbound_at = greatest(kontak.contacts.last_inbound_at, excluded.last_inbound_at)
  returning id into v_contact_id;

  insert into pesan.conversations (contact_id, whatsapp_account_id, last_message_at, unanswered_since)
  values (v_contact_id, v_account_id, p_provider_timestamp, p_provider_timestamp)
  on conflict (contact_id, whatsapp_account_id) do update
    set last_message_at = greatest(pesan.conversations.last_message_at, excluded.last_message_at),
        unanswered_since = coalesce(pesan.conversations.unanswered_since, excluded.unanswered_since),
        status = 'open'
  returning id into v_conversation_id;

  insert into pesan.messages (conversation_id, direction, sender, type, body, wamid, raw, provider_timestamp)
  values (v_conversation_id, 'inbound', 'contact', p_type, p_body, p_wamid, p_raw, p_provider_timestamp)
  on conflict (wamid) do nothing
  returning id into v_message_id;

  if v_message_id is null then
    return jsonb_build_object('status', 'duplicate', 'conversation_id', v_conversation_id);
  end if;
  return jsonb_build_object('status', 'stored', 'conversation_id', v_conversation_id);
end;
$function$;

CREATE OR REPLACE FUNCTION pesan.prepare_resend(p_message_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_conversation_id uuid;
  v_type text;
  v_last_inbound timestamptz;
begin
  select m.conversation_id, m.type into v_conversation_id, v_type
  from pesan.messages m
  where m.id = p_message_id and m.direction = 'outbound' and m.sender = 'staff' and m.status = 'failed';
  if v_conversation_id is null then
    raise exception 'Pesan ini tidak bisa dikirim ulang.' using errcode = 'P0002';
  end if;
  if not private.can_handle_conversation(v_conversation_id) then
    raise exception 'Ambil Percakapan ini dulu sebelum mengirim ulang.' using errcode = '42501';
  end if;
  select ct.last_inbound_at into v_last_inbound
  from pesan.conversations c join kontak.contacts ct on ct.id = c.contact_id where c.id = v_conversation_id;
  if v_type = 'text' and (v_last_inbound is null or v_last_inbound <= now() - interval '24 hours') then
    raise exception 'Jendela Layanan sudah tertutup. Kirim Template.' using errcode = 'P0001';
  end if;
  update pesan.messages
  set status = 'pending', error_code = null, idempotency_key = gen_random_uuid(), sent_by_user_id = auth.uid()
  where id = p_message_id;
end;
$function$;

CREATE OR REPLACE FUNCTION pesan.queue_outbound_message(p_conversation_id uuid, p_type text, p_body text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_last_inbound timestamptz;
  v_id uuid;
  v_key uuid := gen_random_uuid();
begin
  if not private.can_handle_conversation(p_conversation_id) then
    raise exception 'Ambil Percakapan ini dulu sebelum membalas.' using errcode = '42501';
  end if;
  if p_type not in ('text', 'template') then
    raise exception 'Jenis pesan tidak didukung.' using errcode = '22023';
  end if;
  if p_type = 'text' and char_length(coalesce(btrim(p_body), '')) not between 1 and 4096 then
    raise exception 'Pesan harus 1 sampai 4.096 karakter.' using errcode = '22023';
  end if;

  select ct.last_inbound_at into v_last_inbound
  from pesan.conversations c join kontak.contacts ct on ct.id = c.contact_id
  where c.id = p_conversation_id;
  if p_type = 'text' and (v_last_inbound is null or v_last_inbound <= now() - interval '24 hours') then
    raise exception 'Jendela Layanan sudah tertutup. Kirim Template.' using errcode = 'P0001';
  end if;

  insert into pesan.messages (conversation_id, direction, sender, type, body, status, idempotency_key, sent_by_user_id, outbound_payload)
  values (p_conversation_id, 'outbound', 'staff', p_type, p_body, 'pending', v_key, auth.uid(), p_payload)
  returning id into v_id;

  update pesan.conversations
  set last_message_at = now(), unanswered_since = null, status = 'open'
  where id = p_conversation_id;

  return jsonb_build_object('message_id', v_id, 'idempotency_key', v_key);
end;
$function$;

CREATE OR REPLACE FUNCTION sistem.record_webhook_event(p_event_id text, p_event_type text, p_source text, p_payload jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_id bigint;
begin
  insert into sistem.webhook_events (event_id, event_type, source, payload)
  values (p_event_id, p_event_type, p_source, p_payload)
  on conflict (event_id) do nothing
  returning id into v_id;
  if v_id is null then
    return false;
  end if;
  insert into sistem.jobs (type, payload) values ('process_webhook_event', jsonb_build_object('webhook_event_id', v_id));
  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION pesan.resolve_conversation(p_conversation_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.can_handle_conversation(p_conversation_id) then
    raise exception 'Hanya staf yang memegang Percakapan ini atau Admin.' using errcode = '42501';
  end if;
  update pesan.conversations
  set status = 'resolved', assigned_to = null, unanswered_since = null
  where id = p_conversation_id;
end;
$function$;

CREATE OR REPLACE FUNCTION pesan.return_to_ai(p_conversation_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.can_handle_conversation(p_conversation_id) then
    raise exception 'Hanya staf yang memegang Percakapan ini atau Admin.' using errcode = '42501';
  end if;
  update pesan.conversations
  set mode = 'ai', assigned_to = null, handover_reason = null
  where id = p_conversation_id;
end;
$function$;

CREATE OR REPLACE FUNCTION kontak.search_contacts(p_query text DEFAULT ''::text, p_contact_type text DEFAULT NULL::text, p_study_program_id uuid DEFAULT NULL::uuid, p_cohort_year integer DEFAULT NULL::integer, p_label_id uuid DEFAULT NULL::uuid, p_consent_status text DEFAULT NULL::text, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, phone_e164 text, name text, contact_type text, study_program_id uuid, study_program_name text, study_program_level text, cohort_year smallint, consent_status text, consent_at timestamp with time zone, created_at timestamp with time zone, label_ids uuid[], total_count bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
    array(select cl.label_id from kontak.contact_labels cl where cl.contact_id = c.id order by cl.created_at),
    count(*) over ()
  from kontak.contacts c
  cross join pattern p
  left join kontak.study_programs sp on sp.id = c.study_program_id
  where (p.q is null or c.name ilike p.name_like or (p.phone_like is not null and substr(c.phone_e164, 2) like p.phone_like))
    and (p_contact_type is null or c.contact_type = p_contact_type)
    and (p_study_program_id is null or c.study_program_id = p_study_program_id)
    and (p_cohort_year is null or c.cohort_year = p_cohort_year)
    and (p_consent_status is null or c.consent_status = p_consent_status)
    and (p_label_id is null or exists (
      select 1 from kontak.contact_labels cl where cl.contact_id = c.id and cl.label_id = p_label_id
    ))
  order by c.created_at desc, c.id
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$function$;

CREATE OR REPLACE FUNCTION pengguna.staff_names(p_ids uuid[])
 RETURNS TABLE(id uuid, name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id, coalesce(nullif(p.name, ''), 'Staf') as name
  from pengguna.profiles p
  where (select private.is_active_user())
    and p.id = any (p_ids)
  limit 500;
$function$;

-- 4) Pastikan tidak ada lagi yang tertinggal di public selain fungsi bawaan Supabase ---------------
do $$
declare
  v_left text;
begin
  select string_agg(c.relname, ', ') into v_left
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p');
  if v_left is not null then
    raise exception 'Masih ada tabel di public: %', v_left;
  end if;
  select string_agg(p.proname, ', ') into v_left
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('pengguna', 'kontak', 'pesan', 'kampanye', 'sistem', 'private')
    and p.prokind = 'f'
    -- CASE menjamin pg_get_functiondef hanya dipanggil untuk fungsi biasa di schema di atas.
    and case when n.nspname in ('pengguna', 'kontak', 'pesan', 'kampanye', 'sistem', 'private') and p.prokind = 'f'
             then pg_get_functiondef(p.oid) ~ '\mpublic\.' else false end;
  if v_left is not null then
    raise exception 'Fungsi masih menyebut public.: %', v_left;
  end if;
end;
$$;

notify pgrst, 'reload schema';
