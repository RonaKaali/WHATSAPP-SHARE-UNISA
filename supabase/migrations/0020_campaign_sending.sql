-- Fase 10: Kampanye — Kirim & Pantau.
--  1) ID pesan Kirimdev (ADR 0006) dan atribusi balasan
--  2) Batas laju kirim (token bucket per nomor WhatsApp UNISA)
--  3) Mulai / jadwalkan Kampanye, bekukan penerima
--  4) Runner: ambil penerima, catat hasil kirim, jeda otomatis, selesai otomatis
--  5) Aksi Admin: jeda, lanjut, batal, batalkan jadwal, kirim ulang gagal sementara
--  6) Status pesan (webhook) untuk pesan & Penerima Kampanye; event message.sent; balasan Kontak
--  7) Realtime

-- 1) ID pesan & atribusi --------------------------------------------------------------------------

alter table pesan.messages add column provider_message_id text;
create unique index messages_provider_message_id on pesan.messages (provider_message_id) where provider_message_id is not null;

alter table kampanye.campaign_recipients
  add column provider_message_id text unique,
  add column message_id uuid references pesan.messages (id) on delete set null;

alter table pesan.messages drop constraint messages_sender_check;
alter table pesan.messages add constraint messages_sender_check
  check (sender in ('contact', 'ai', 'staff', 'campaign', 'system'));

-- Kolom sudah ada sejak 0009 (sebelum tabel Kampanye ada); kini diberi foreign key.
alter table pesan.conversations
  add constraint conversations_attributed_campaign_id_fkey foreign key (attributed_campaign_id)
  references kampanye.campaigns (id) on delete set null;

-- 2) Token bucket ---------------------------------------------------------------------------------

create table sistem.rate_buckets (
  whatsapp_account_id uuid primary key references pesan.whatsapp_accounts (id) on delete cascade,
  tokens numeric not null default 0,
  refilled_at timestamptz not null
);
alter table sistem.rate_buckets enable row level security;
revoke all on sistem.rate_buckets from anon, authenticated;

/**
 * Mengambil hingga p_wanted token kirim untuk satu nomor WhatsApp. Terisi p_rate_per_minute per menit,
 * paling banyak 10 detik laju (minimal 1). Bucket baru mulai kosong. Baris dikunci, jadi dua runner
 * bersamaan tidak pernah melebihi laju. Mengembalikan {granted, wait_seconds}.
 */
create function sistem.take_send_tokens(p_account_id uuid, p_wanted integer, p_rate_per_minute integer, p_now timestamptz)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_rate numeric := greatest(p_rate_per_minute, 1) / 60.0;
  v_capacity numeric := greatest(1, ceil(greatest(p_rate_per_minute, 1) / 6.0));
  v_bucket record;
  v_tokens numeric;
  v_granted integer;
begin
  insert into sistem.rate_buckets (whatsapp_account_id, tokens, refilled_at)
  values (p_account_id, 0, p_now)
  on conflict (whatsapp_account_id) do nothing;

  select tokens, refilled_at into v_bucket from sistem.rate_buckets where whatsapp_account_id = p_account_id for update;
  v_tokens := least(v_capacity, v_bucket.tokens + greatest(0, extract(epoch from (p_now - v_bucket.refilled_at))) * v_rate);
  v_granted := least(greatest(coalesce(p_wanted, 0), 0), floor(v_tokens))::integer;
  v_tokens := v_tokens - v_granted;

  update sistem.rate_buckets
  set tokens = v_tokens, refilled_at = greatest(v_bucket.refilled_at, p_now)
  where whatsapp_account_id = p_account_id;

  return jsonb_build_object(
    'granted', v_granted,
    'wait_seconds', case when v_granted > 0 then 0 else greatest(1, ceil((1 - v_tokens) / v_rate)) end
  );
end;
$$;

-- 3) Mulai Kampanye -------------------------------------------------------------------------------

/** Rapikan teks isian: spasi beruntun jadi satu, tanpa spasi di tepi (sama dengan resolveParams di TS). */
create function private.clean_param(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'), '^ | $', '', 'g');
$$;

/** Isian {{1}}…{{n}} untuk satu Kontak dari pemetaan variabel (lihat src/domain/campaigns.ts resolveParams). */
create function private.resolve_params(p_mapping jsonb, p_name text, p_study_program text, p_cohort_year integer)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    case m.item ->> 'source'
      when 'fixed' then private.clean_param(m.item ->> 'value')
      else coalesce(
        nullif(private.clean_param(case m.item ->> 'source'
          when 'name' then p_name
          when 'study_program' then p_study_program
          when 'cohort_year' then p_cohort_year::text
        end), ''),
        private.clean_param(m.item ->> 'fallback'))
    end
    order by m.n), '[]'::jsonb)
  from jsonb_array_elements(p_mapping) with ordinality as m (item, n);
$$;

/** Alasan pemetaan variabel belum lengkap, atau null bila lengkap. */
create function private.mapping_error(p_mapping jsonb, p_variable_count integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(p_mapping) is distinct from 'array' or jsonb_array_length(p_mapping) <> p_variable_count
      then 'Isian variabel Template belum lengkap.'
    when exists (
      select 1 from jsonb_array_elements(p_mapping) m (item)
      where (case when m.item ->> 'source' = 'fixed' then m.item ->> 'value' else m.item ->> 'fallback' end) is null
         or private.clean_param(case when m.item ->> 'source' = 'fixed' then m.item ->> 'value' else m.item ->> 'fallback' end) = ''
         or (case when m.item ->> 'source' = 'fixed' then m.item ->> 'value' else m.item ->> 'fallback' end) ~ '[\n\t]| {5,}'
         or coalesce(m.item ->> 'source', '') not in ('name', 'study_program', 'cohort_year', 'fixed'))
      then 'Isian variabel Template belum lengkap.'
    else null
  end;
$$;

/**
 * Membekukan penerima (Filter Audiens + aturan Persetujuan saat ini), lalu menjalankan Kampanye.
 * Penerima nol → error. Dipanggil dari start_campaign dan dari job jadwal.
 */
create function private.begin_campaign(p_campaign_id uuid, p_now timestamptz)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_campaign record;
  v_count integer;
begin
  select c.*, t.variable_count into v_campaign
  from kampanye.campaigns c join pesan.templates t on t.id = c.template_id
  where c.id = p_campaign_id for update of c;

  insert into kampanye.campaign_recipients (campaign_id, contact_id, resolved_params)
  select p_campaign_id, a.id,
         private.resolve_params(v_campaign.variable_mapping, a.name,
           case when sp.id is null then null else sp.level || ' ' || sp.name end, a.cohort_year)
  from private.audience_contacts(v_campaign.audience_filter) a
  left join kontak.study_programs sp on sp.id = a.study_program_id
  where private.campaign_exclusion(v_campaign.kind, a.consent_status) is null
  on conflict (campaign_id, contact_id) do nothing;
  get diagnostics v_count = row_count;

  if v_count = 0 then
    raise exception 'Belum ada penerima. Ubah Filter Audiens atau lengkapi Persetujuan Kontak.' using errcode = 'P0001';
  end if;

  update kampanye.campaigns
  set status = 'running', started_at = p_now, paused_reason = null
  where id = p_campaign_id;

  insert into sistem.jobs (type, payload, run_at, dedupe_key)
  values ('send_campaign_batch', jsonb_build_object('campaign_id', p_campaign_id), p_now, 'send_campaign_batch:' || p_campaign_id)
  on conflict do nothing;
  return v_count;
end;
$$;

/**
 * Admin: kirim sekarang (p_scheduled_at kosong atau ≤ 1 menit lagi) atau jadwalkan. Hanya dari draft.
 * Mengembalikan {status, recipients}.
 */
create function kampanye.start_campaign(p_campaign_id uuid, p_scheduled_at timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign record;
  v_error text;
  v_count integer;
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa mengirim Kampanye.' using errcode = '42501';
  end if;
  select c.*, t.available, t.variable_count into v_campaign
  from kampanye.campaigns c left join pesan.templates t on t.id = c.template_id
  where c.id = p_campaign_id for update of c;
  if not found then
    raise exception 'Kampanye tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v_campaign.status <> 'draft' then
    raise exception 'Kampanye ini sudah tidak berstatus draft.' using errcode = 'P0001';
  end if;
  if v_campaign.template_id is null then
    raise exception 'Template belum dipilih.' using errcode = 'P0001';
  end if;
  if not v_campaign.available then
    raise exception 'Template ini tidak lagi disetujui atau sudah dihapus di Kirimdev. Pilih Template lain.' using errcode = 'P0001';
  end if;
  v_error := private.mapping_error(v_campaign.variable_mapping, v_campaign.variable_count);
  if v_error is not null then
    raise exception '%', v_error using errcode = 'P0001';
  end if;

  if p_scheduled_at is not null and p_scheduled_at > now() + interval '1 minute' then
    if p_scheduled_at > now() + interval '90 days' then
      raise exception 'Jadwal paling lambat 90 hari dari sekarang.' using errcode = '22023';
    end if;
    -- Pastikan saat ini ada penerima; penerima tetap dibekukan saat jadwal tiba.
    if not exists (
      select 1 from private.audience_contacts(v_campaign.audience_filter) a
      where private.campaign_exclusion(v_campaign.kind, a.consent_status) is null
    ) then
      raise exception 'Belum ada penerima. Ubah Filter Audiens atau lengkapi Persetujuan Kontak.' using errcode = 'P0001';
    end if;
    update kampanye.campaigns set status = 'scheduled', scheduled_at = p_scheduled_at where id = p_campaign_id;
    delete from sistem.jobs where dedupe_key = 'start_campaign:' || p_campaign_id and status = 'pending';
    insert into sistem.jobs (type, payload, run_at, dedupe_key)
    values ('start_campaign', jsonb_build_object('campaign_id', p_campaign_id), p_scheduled_at, 'start_campaign:' || p_campaign_id);
    return jsonb_build_object('status', 'scheduled');
  end if;

  update kampanye.campaigns set scheduled_at = null where id = p_campaign_id;
  v_count := private.begin_campaign(p_campaign_id, now());
  return jsonb_build_object('status', 'running', 'recipients', v_count);
end;
$$;

/** Job start_campaign: jadwal tiba. Tidak ada penerima → dibatalkan dengan alasan. */
create function kampanye.begin_scheduled_campaign(p_campaign_id uuid, p_now timestamptz)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
begin
  select status into v_status from kampanye.campaigns where id = p_campaign_id for update;
  if v_status is distinct from 'scheduled' then
    return coalesce(v_status, 'missing');
  end if;
  begin
    perform private.begin_campaign(p_campaign_id, p_now);
  exception when sqlstate 'P0001' then
    update kampanye.campaigns
    set status = 'cancelled', completed_at = p_now,
        paused_reason = 'Saat jadwal tiba tidak ada penerima yang memenuhi syarat.',
        stats = private.campaign_stats(p_campaign_id)
    where id = p_campaign_id;
    return 'cancelled';
  end;
  if not (select t.available from kampanye.campaigns c join pesan.templates t on t.id = c.template_id where c.id = p_campaign_id) then
    update kampanye.campaigns
    set status = 'paused', paused_reason = 'Template tidak lagi disetujui saat jadwal tiba. Sinkronkan Template, lalu lanjutkan atau batalkan.'
    where id = p_campaign_id;
    return 'paused';
  end if;
  return 'running';
end;
$$;

-- 4) Runner ---------------------------------------------------------------------------------------

/** Jumlah penerima per status, termasuk yang sudah membalas. */
create function private.campaign_stats(p_campaign_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*),
    'pending', count(*) filter (where status = 'pending'),
    'queued', count(*) filter (where status = 'queued'),
    'sent', count(*) filter (where status in ('sent', 'delivered', 'read')),
    'delivered', count(*) filter (where status in ('delivered', 'read')),
    'read', count(*) filter (where status = 'read'),
    'failed', count(*) filter (where status = 'failed'),
    'failed_retryable', count(*) filter (where status = 'failed' and retryable),
    'skipped', count(*) filter (where status = 'skipped'),
    'replied', count(*) filter (where replied_at is not null)
  )
  from kampanye.campaign_recipients where campaign_id = p_campaign_id;
$$;

/**
 * Statistik Kampanye yang sudah berakhir. Angka tidak pernah turun (mis. setelah Penghapusan Data Kontak),
 * tetapi bertambah bila status diterima/dibaca/balasan datang belakangan.
 */
create function private.refresh_campaign_stats(p_campaign_id uuid)
returns void
language sql
set search_path = ''
as $$
  update kampanye.campaigns c
  set stats = (
    select coalesce(jsonb_object_agg(k, greatest(coalesce((c.stats ->> k)::bigint, 0), (n.v)::bigint)), '{}'::jsonb)
    from jsonb_each_text(private.campaign_stats(p_campaign_id)) as n (k, v)
  )
  where c.id = p_campaign_id and c.status in ('completed', 'cancelled');
$$;

/**
 * Mengambil hingga p_limit penerima berikutnya untuk dikirim. Penerima yang Persetujuannya berubah sebelum
 * gilirannya ditandai `skipped`. Penerima `queued` yang tertinggal (runner berhenti di tengah) diambil lagi
 * setelah 5 menit dengan Idempotency-Key yang sama.
 */
create function kampanye.claim_recipients(p_campaign_id uuid, p_limit integer, p_now timestamptz)
returns table (recipient_id uuid, contact_id uuid, phone_e164 text, params jsonb, idempotency_key uuid)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_kind text;
begin
  select kind into v_kind from kampanye.campaigns where id = p_campaign_id and status = 'running';
  if not found then
    return;
  end if;

  return query
  with picked as (
    select r.id, private.campaign_exclusion(v_kind, ct.consent_status) as excluded
    from kampanye.campaign_recipients r
    join kontak.contacts ct on ct.id = r.contact_id
    where r.campaign_id = p_campaign_id
      and (r.status = 'pending' or (r.status = 'queued' and r.queued_at < p_now - interval '5 minutes'))
    order by r.created_at, r.id
    limit least(greatest(p_limit, 1), 50)
    for update of r skip locked
  ),
  skipped as (
    update kampanye.campaign_recipients r
    set status = 'skipped', error_code = p.excluded,
        error_message = case p.excluded when 'opted_out' then 'Kontak Berhenti Berlangganan sebelum gilirannya.'
                                        else 'Persetujuan Kontak berubah sebelum gilirannya.' end
    from picked p where r.id = p.id and p.excluded is not null
    returning r.id
  ),
  queued as (
    update kampanye.campaign_recipients r
    set status = 'queued', queued_at = p_now
    from picked p where r.id = p.id and p.excluded is null
    returning r.id, r.contact_id, r.resolved_params, r.idempotency_key, r.created_at
  )
  select q.id, q.contact_id, ct.phone_e164, q.resolved_params, q.idempotency_key
  from queued q join kontak.contacts ct on ct.id = q.contact_id
  order by q.created_at, q.id;
end;
$$;

/**
 * Pesan Kampanye terkirim: simpan di Percakapan Kontak sebagai outbound/campaign dan tandai penerima `sent`.
 * Aman dipanggil ulang.
 */
create function kampanye.record_recipient_sent(p_recipient_id uuid, p_provider_id text, p_wamid text, p_body text, p_now timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v record;
  v_conversation_id uuid;
  v_message_id uuid;
begin
  select r.id, r.contact_id, r.status, r.message_id, r.idempotency_key, c.id as campaign_id, t.whatsapp_account_id
    into v
  from kampanye.campaign_recipients r
  join kampanye.campaigns c on c.id = r.campaign_id
  join pesan.templates t on t.id = c.template_id
  where r.id = p_recipient_id for update of r;
  if not found or v.status in ('sent', 'delivered', 'read') then
    return;
  end if;

  insert into pesan.conversations (contact_id, whatsapp_account_id, last_message_at)
  values (v.contact_id, v.whatsapp_account_id, p_now)
  on conflict (contact_id, whatsapp_account_id) do update
    set last_message_at = greatest(pesan.conversations.last_message_at, excluded.last_message_at)
  returning id into v_conversation_id;

  insert into pesan.messages (conversation_id, direction, sender, type, body, status, wamid, provider_message_id, idempotency_key, raw)
  values (v_conversation_id, 'outbound', 'campaign', 'template', p_body, 'sent', p_wamid, p_provider_id, v.idempotency_key,
          jsonb_build_object('campaign_id', v.campaign_id))
  on conflict do nothing
  returning id into v_message_id;
  if v_message_id is null then
    select id into v_message_id from pesan.messages where idempotency_key = v.idempotency_key;
  end if;

  update kampanye.campaign_recipients
  set status = 'sent', sent_at = p_now, wamid = coalesce(p_wamid, wamid), provider_message_id = coalesce(p_provider_id, provider_message_id),
      message_id = v_message_id, error_code = null, error_message = null, retryable = false
  where id = p_recipient_id;
end;
$$;

/** Gagal kirim. p_opt_out: Kontak menolak promosi di WhatsApp → Berhenti Berlangganan. */
create function kampanye.record_recipient_failed(p_recipient_id uuid, p_code text, p_message text, p_retryable boolean, p_opt_out boolean, p_now timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_contact_id uuid;
begin
  update kampanye.campaign_recipients
  set status = 'failed', failed_at = p_now, error_code = left(p_code, 100), error_message = left(p_message, 500), retryable = coalesce(p_retryable, false)
  where id = p_recipient_id and status in ('queued', 'pending')
  returning contact_id into v_contact_id;
  if v_contact_id is not null and p_opt_out then
    update kontak.contacts
    set consent_status = 'opted_out', consent_at = p_now, consent_source = 'WhatsApp: Kontak menolak pesan promosi'
    where id = v_contact_id and consent_status <> 'opted_out';
  end if;
end;
$$;

/** Kembalikan penerima yang sudah diambil tetapi belum dikirim (jeda, batas laju, gangguan sementara). */
create function kampanye.release_recipients(p_recipient_ids uuid[])
returns void
language sql
set search_path = ''
as $$
  update kampanye.campaign_recipients set status = 'pending', queued_at = null
  where id = any (p_recipient_ids) and status = 'queued';
$$;

/** Runner menjeda Kampanye (mis. Template berhenti disetujui) dengan alasan yang tampil ke Admin. */
create function kampanye.pause_campaign_system(p_campaign_id uuid, p_reason text)
returns void
language sql
set search_path = ''
as $$
  update kampanye.campaigns set status = 'paused', paused_reason = left(p_reason, 300)
  where id = p_campaign_id and status = 'running';
$$;

/** Selesai otomatis bila tidak ada lagi penerima `pending`/`queued`. Mengembalikan true bila selesai. */
create function kampanye.finish_campaign_if_done(p_campaign_id uuid, p_now timestamptz)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from kampanye.campaign_recipients where campaign_id = p_campaign_id and status in ('pending', 'queued')) then
    return false;
  end if;
  update kampanye.campaigns
  set status = 'completed', completed_at = p_now, stats = private.campaign_stats(p_campaign_id)
  where id = p_campaign_id and status = 'running';
  return found;
end;
$$;

-- 5) Aksi Admin -----------------------------------------------------------------------------------

create function kampanye.pause_campaign(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa menjeda Kampanye.' using errcode = '42501';
  end if;
  update kampanye.campaigns set status = 'paused', paused_reason = 'Dijeda Admin.'
  where id = p_campaign_id and status = 'running';
  if not found then
    raise exception 'Hanya Kampanye yang sedang dikirim yang bisa dijeda.' using errcode = 'P0001';
  end if;
end;
$$;

create function kampanye.resume_campaign(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa melanjutkan Kampanye.' using errcode = '42501';
  end if;
  update kampanye.campaigns set status = 'running', paused_reason = null
  where id = p_campaign_id and status = 'paused';
  if not found then
    raise exception 'Hanya Kampanye yang dijeda yang bisa dilanjutkan.' using errcode = 'P0001';
  end if;
  insert into sistem.jobs (type, payload, dedupe_key)
  values ('send_campaign_batch', jsonb_build_object('campaign_id', p_campaign_id), 'send_campaign_batch:' || p_campaign_id)
  on conflict do nothing;
end;
$$;

/** Batal: penerima yang belum dikirim → `skipped`. */
create function kampanye.cancel_campaign(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa membatalkan Kampanye.' using errcode = '42501';
  end if;
  perform 1 from kampanye.campaigns where id = p_campaign_id and status in ('running', 'paused') for update;
  if not found then
    raise exception 'Hanya Kampanye yang sedang dikirim atau dijeda yang bisa dibatalkan.' using errcode = 'P0001';
  end if;
  update kampanye.campaign_recipients
  set status = 'skipped', error_code = 'cancelled', error_message = 'Kampanye dibatalkan sebelum gilirannya.'
  where campaign_id = p_campaign_id and status in ('pending', 'queued');
  update kampanye.campaigns
  set status = 'cancelled', completed_at = now(), paused_reason = null, stats = private.campaign_stats(p_campaign_id)
  where id = p_campaign_id;
end;
$$;

/** Batalkan jadwal: Kampanye terjadwal kembali menjadi draft (bisa diubah dan dijadwalkan ulang). */
create function kampanye.unschedule_campaign(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa membatalkan jadwal.' using errcode = '42501';
  end if;
  update kampanye.campaigns set status = 'draft', scheduled_at = null
  where id = p_campaign_id and status = 'scheduled';
  if not found then
    raise exception 'Kampanye ini tidak sedang terjadwal (mungkin sudah mulai).' using errcode = 'P0001';
  end if;
  delete from sistem.jobs where dedupe_key = 'start_campaign:' || p_campaign_id and status = 'pending';
end;
$$;

/** Kirim ulang penerima `failed` yang gagal sementara, dengan Idempotency-Key baru. */
create function kampanye.retry_failed_recipients(p_campaign_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_count integer;
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa mengirim ulang.' using errcode = '42501';
  end if;
  select status into v_status from kampanye.campaigns where id = p_campaign_id for update;
  if v_status is null or v_status not in ('running', 'paused', 'completed') then
    raise exception 'Kirim ulang hanya untuk Kampanye yang sedang dikirim, dijeda, atau selesai.' using errcode = 'P0001';
  end if;
  update kampanye.campaign_recipients
  set status = 'pending', idempotency_key = gen_random_uuid(), error_code = null, error_message = null,
      retryable = false, failed_at = null, queued_at = null
  where campaign_id = p_campaign_id and status = 'failed' and retryable;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'Tidak ada penerima yang gagal sementara.' using errcode = 'P0001';
  end if;
  if v_status = 'completed' then
    update kampanye.campaigns set status = 'running', completed_at = null where id = p_campaign_id;
    v_status := 'running';
  end if;
  if v_status = 'running' then
    insert into sistem.jobs (type, payload, dedupe_key)
    values ('send_campaign_batch', jsonb_build_object('campaign_id', p_campaign_id), 'send_campaign_batch:' || p_campaign_id)
    on conflict do nothing;
  end if;
  return v_count;
end;
$$;

/** Progres untuk halaman detail (Admin). */
create function kampanye.campaign_progress(p_campaign_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Hanya Admin yang bisa melihat Kampanye.' using errcode = '42501';
  end if;
  return private.campaign_stats(p_campaign_id);
end;
$$;

/** Kampanye yang pernah diterima satu Kontak (panel profil Inbox; semua pengguna aktif). */
create function kampanye.contact_campaigns(p_contact_id uuid)
returns table (name text, kind text, status text, sent_at timestamptz, replied_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.name, c.kind, r.status, r.sent_at, r.replied_at
  from kampanye.campaign_recipients r join kampanye.campaigns c on c.id = r.campaign_id
  where (select private.is_active_user()) and r.contact_id = p_contact_id
    and r.status in ('sent', 'delivered', 'read', 'failed')
  order by coalesce(r.sent_at, r.failed_at) desc nulls last
  limit 20;
$$;

-- 6) Status pesan, message.sent, balasan ---------------------------------------------------------

/**
 * Status pesan per wamid (atau ID Kirimdev untuk gagal sebelum Meta) untuk pesan di Percakapan dan
 * Penerima Kampanye. State machine tidak mundur. true bila ada yang cocok.
 */
create or replace function pesan.apply_message_status(p_wamid text, p_status text, p_error_code text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_current text;
  v_next text;
  v_matched boolean := false;
  v_recipient record;
  v_rank_current int;
  v_rank_new int;
begin
  select id, status into v_id, v_current from pesan.messages
  where wamid = p_wamid or provider_message_id = p_wamid
  order by (wamid = p_wamid) desc nulls last limit 1 for update;
  if v_id is not null then
    v_matched := true;
    if p_status in ('sent', 'delivered', 'read', 'failed') then
      v_next := private.next_message_status(v_current, p_status);
      if v_next is distinct from v_current then
        update pesan.messages
        set status = v_next,
            error_code = case when v_next = 'failed' then coalesce(p_error_code, error_code) else null end
        where id = v_id;
      end if;
    end if;
  end if;

  select r.id, r.status, r.campaign_id into v_recipient from kampanye.campaign_recipients r
  where r.wamid = p_wamid or r.provider_message_id = p_wamid
  limit 1 for update;
  if v_recipient.id is not null then
    v_matched := true;
    if p_status in ('sent', 'delivered', 'read', 'failed') and v_recipient.status in ('queued', 'sent', 'delivered', 'read', 'failed') then
      v_next := private.next_message_status(case when v_recipient.status = 'queued' then 'pending' else v_recipient.status end, p_status);
      if v_next is distinct from v_recipient.status and v_next <> 'pending' then
        update kampanye.campaign_recipients
        set status = v_next,
            sent_at = coalesce(sent_at, case when v_next in ('sent', 'delivered', 'read') then now() end),
            delivered_at = case when v_next in ('delivered', 'read') then coalesce(delivered_at, now()) else delivered_at end,
            read_at = case when v_next = 'read' then coalesce(read_at, now()) else read_at end,
            failed_at = case when v_next = 'failed' then now() else failed_at end,
            error_code = case when v_next = 'failed' then coalesce(left(p_error_code, 100), error_code) else null end,
            error_message = case when v_next = 'failed' then coalesce(error_message, 'WhatsApp gagal mengantarkan pesan.') else null end,
            retryable = false
        where id = v_recipient.id;
        perform private.refresh_campaign_stats(v_recipient.campaign_id);
      end if;
    end if;
  end if;
  return v_matched;
end;
$$;

/** Urutan status yang tidak mundur (lihat src/domain/message-status.ts nextMessageStatus). */
create function private.next_message_status(p_current text, p_incoming text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_current is null then p_incoming
    when p_incoming = 'failed' then case when p_current in ('delivered', 'read') then p_current else 'failed' end
    when p_current = 'failed' then case when p_incoming in ('delivered', 'read') then p_incoming else 'failed' end
    when (case p_incoming when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 else 0 end)
       > (case p_current when 'pending' then 0 when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 else 0 end)
      then p_incoming
    else p_current
  end;
$$;

/**
 * Event message.sent (Kirimdev): hubungkan ID Kirimdev dengan wamid, lalu proses ulang event message.status
 * untuk wamid itu yang datang lebih dulu dan ditandai `ignored`. true bila ada pesan/penerima yang cocok.
 */
create function pesan.link_provider_message(p_provider_id text, p_wamid text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_matched boolean := false;
begin
  update pesan.messages set wamid = p_wamid where provider_message_id = p_provider_id and wamid is null;
  v_matched := found;
  update kampanye.campaign_recipients set wamid = p_wamid where provider_message_id = p_provider_id and wamid is null;
  v_matched := v_matched or found;
  if exists (select 1 from pesan.messages where provider_message_id = p_provider_id)
     or exists (select 1 from kampanye.campaign_recipients where provider_message_id = p_provider_id) then
    v_matched := true;
  end if;
  if v_matched then
    with again as (
      update sistem.webhook_events
      set status = 'received', error = null, processed_at = null
      where event_type = 'message.status' and status = 'ignored' and payload::text like '%"' || p_wamid || '"%'
      returning id
    )
    insert into sistem.jobs (type, payload)
    select 'process_webhook_event', jsonb_build_object('webhook_event_id', id) from again;
  end if;
  return v_matched;
end;
$$;

/**
 * Pesan masuk yang baru: tandai balasan pertama ke Kampanye terakhir yang terkirim ke Kontak dalam
 * `attribution_days`, dan catat Kampanye itu di Percakapan (Atribusi Kampanye).
 */
create function pesan.attribute_reply(p_conversation_id uuid, p_at timestamptz)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_contact_id uuid;
  v_days integer;
  v_recipient record;
begin
  select contact_id into v_contact_id from pesan.conversations where id = p_conversation_id;
  select attribution_days into v_days from sistem.ai_settings limit 1;
  select r.id, r.campaign_id into v_recipient
  from kampanye.campaign_recipients r
  where r.contact_id = v_contact_id and r.status in ('sent', 'delivered', 'read')
    and r.sent_at <= p_at and r.sent_at > p_at - make_interval(days => coalesce(v_days, 7))
  order by r.sent_at desc limit 1;
  if v_recipient.id is null then
    return null;
  end if;
  update kampanye.campaign_recipients set replied_at = p_at where id = v_recipient.id and replied_at is null;
  if found then
    perform private.refresh_campaign_stats(v_recipient.campaign_id);
  end if;
  update pesan.conversations set attributed_campaign_id = v_recipient.campaign_id where id = p_conversation_id;
  return v_recipient.campaign_id;
end;
$$;

-- Hak akses fungsi --------------------------------------------------------------------------------

revoke all on function sistem.take_send_tokens(uuid, integer, integer, timestamptz) from public, anon, authenticated;
revoke all on function kampanye.begin_scheduled_campaign(uuid, timestamptz) from public, anon, authenticated;
revoke all on function kampanye.claim_recipients(uuid, integer, timestamptz) from public, anon, authenticated;
revoke all on function kampanye.record_recipient_sent(uuid, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function kampanye.record_recipient_failed(uuid, text, text, boolean, boolean, timestamptz) from public, anon, authenticated;
revoke all on function kampanye.release_recipients(uuid[]) from public, anon, authenticated;
revoke all on function kampanye.pause_campaign_system(uuid, text) from public, anon, authenticated;
revoke all on function kampanye.finish_campaign_if_done(uuid, timestamptz) from public, anon, authenticated;
revoke all on function pesan.link_provider_message(text, text) from public, anon, authenticated;
revoke all on function pesan.attribute_reply(uuid, timestamptz) from public, anon, authenticated;
grant execute on function sistem.take_send_tokens(uuid, integer, integer, timestamptz),
  kampanye.begin_scheduled_campaign(uuid, timestamptz),
  kampanye.claim_recipients(uuid, integer, timestamptz),
  kampanye.record_recipient_sent(uuid, text, text, text, timestamptz),
  kampanye.record_recipient_failed(uuid, text, text, boolean, boolean, timestamptz),
  kampanye.release_recipients(uuid[]),
  kampanye.pause_campaign_system(uuid, text),
  kampanye.finish_campaign_if_done(uuid, timestamptz),
  pesan.link_provider_message(text, text),
  pesan.attribute_reply(uuid, timestamptz)
  to service_role;

revoke all on function kampanye.start_campaign(uuid, timestamptz), kampanye.pause_campaign(uuid), kampanye.resume_campaign(uuid),
  kampanye.cancel_campaign(uuid), kampanye.unschedule_campaign(uuid), kampanye.retry_failed_recipients(uuid),
  kampanye.campaign_progress(uuid), kampanye.contact_campaigns(uuid) from public, anon;
grant execute on function kampanye.start_campaign(uuid, timestamptz), kampanye.pause_campaign(uuid), kampanye.resume_campaign(uuid),
  kampanye.cancel_campaign(uuid), kampanye.unschedule_campaign(uuid), kampanye.retry_failed_recipients(uuid),
  kampanye.campaign_progress(uuid), kampanye.contact_campaigns(uuid) to authenticated, service_role;

revoke all on function private.clean_param(text), private.resolve_params(jsonb, text, text, integer), private.mapping_error(jsonb, integer),
  private.begin_campaign(uuid, timestamptz), private.campaign_stats(uuid), private.refresh_campaign_stats(uuid),
  private.next_message_status(text, text) from public, anon, authenticated;
-- Runner (service_role) memanggil fungsi kampanye yang memakai pembantu di schema private.
-- Schema private tetap tidak dibuka ke API, jadi grant ini tidak membuat fungsinya bisa dipanggil dari luar.
grant usage on schema private to service_role;
grant execute on function private.clean_param(text), private.resolve_params(jsonb, text, text, integer),
  private.begin_campaign(uuid, timestamptz), private.campaign_stats(uuid), private.refresh_campaign_stats(uuid),
  private.next_message_status(text, text), private.campaign_exclusion(text, text) to service_role;
-- campaign_progress (Admin, security invoker) membaca statistik lewat campaign_stats.
grant execute on function private.campaign_stats(uuid) to authenticated;

-- 7) Realtime -------------------------------------------------------------------------------------

alter publication supabase_realtime add table kampanye.campaigns, kampanye.campaign_recipients;

notify pgrst, 'reload schema';
