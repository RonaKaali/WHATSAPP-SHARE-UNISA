-- Fase 5: webhook masuk, antrian job (ADR 0003), dan Inbox baca-saja.
-- Penulisan ke tabel ini hanya oleh sistem (service role: webhook & job runner). Pengguna hanya membaca
-- Percakapan & pesan; balasan staf ditambahkan di fase Inbox Staf.

-- 1) Nomor WhatsApp UNISA ---------------------------------------------------------------------------

create table public.whatsapp_accounts (
  id uuid primary key default gen_random_uuid(),
  phone_number_id text not null unique check (char_length(phone_number_id) between 1 and 64),
  display_number text not null default '',
  name text not null default '',
  created_at timestamptz not null default now()
);
alter table public.whatsapp_accounts enable row level security;
revoke all on public.whatsapp_accounts from anon, authenticated;
grant select on public.whatsapp_accounts to authenticated;
create policy "pengguna aktif membaca akun whatsapp" on public.whatsapp_accounts
  for select to authenticated using ((select private.is_active_user()));

-- 2) Percakapan & pesan -----------------------------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts (id) on delete cascade,
  whatsapp_account_id uuid not null references public.whatsapp_accounts (id) on delete restrict,
  mode text not null default 'ai' check (mode in ('ai', 'human')),
  status text not null default 'open' check (status in ('open', 'resolved')),
  handover_reason text,
  assigned_to uuid references public.profiles (id) on delete set null,
  -- Diberi foreign key ke campaigns di fase Kampanye.
  attributed_campaign_id uuid,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (contact_id, whatsapp_account_id)
);
create index conversations_last_message_idx on public.conversations (last_message_at desc, id);
create index conversations_whatsapp_account_id_idx on public.conversations (whatsapp_account_id);
create index conversations_assigned_to_idx on public.conversations (assigned_to);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound')),
  sender text not null check (sender in ('contact', 'ai', 'staff', 'campaign')),
  type text not null check (char_length(type) between 1 and 40),
  body text,
  wamid text unique,
  status text check (status in ('pending', 'sent', 'delivered', 'read', 'failed')),
  error_code text,
  idempotency_key uuid,
  raw jsonb,
  sent_by_user_id uuid references public.profiles (id) on delete set null,
  provider_timestamp timestamptz,
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, provider_timestamp, created_at);
create index messages_sent_by_user_id_idx on public.messages (sent_by_user_id);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
revoke all on public.conversations, public.messages from anon, authenticated;
grant select on public.conversations, public.messages to authenticated;
create policy "pengguna aktif membaca percakapan" on public.conversations
  for select to authenticated using ((select private.is_active_user()));
create policy "pengguna aktif membaca pesan" on public.messages
  for select to authenticated using ((select private.is_active_user()));

-- 3) Event webhook, antrian job, dan detak runner (hanya service role) -------------------------------

create table public.webhook_events (
  id bigint generated always as identity primary key,
  -- Kunci anti-duplikat dari X-Kirim-Event-Id (lihat src/domain/kirim-events.ts).
  event_id text not null unique,
  event_type text not null,
  source text not null check (source in ('meta', 'kirim')),
  payload jsonb not null,
  status text not null default 'received' check (status in ('received', 'processed', 'failed', 'ignored')),
  error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
create index webhook_events_status_idx on public.webhook_events (status, received_at desc);

create table public.jobs (
  id bigint generated always as identity primary key,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'failed')),
  run_at timestamptz not null default now(),
  attempts integer not null default 0,
  max_attempts integer not null default 5 check (max_attempts > 0),
  locked_until timestamptz,
  last_error text,
  dedupe_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_ready_idx on public.jobs (run_at, id) where status in ('pending', 'running');
create unique index jobs_dedupe_active_key on public.jobs (dedupe_key) where status in ('pending', 'running');
create trigger touch_updated_at before update on public.jobs
  for each row execute function private.touch_updated_at();

create table public.runner_heartbeats (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  jobs_done integer not null default 0
);
create index runner_heartbeats_started_idx on public.runner_heartbeats (started_at desc);

alter table public.webhook_events enable row level security;
alter table public.jobs enable row level security;
alter table public.runner_heartbeats enable row level security;
revoke all on public.webhook_events, public.jobs, public.runner_heartbeats from anon, authenticated;

-- 4) Fungsi sistem ----------------------------------------------------------------------------------

/** Menyimpan event webhook sekali saja dan menjadwalkan pemrosesannya. true = event baru. */
create function public.record_webhook_event(p_event_id text, p_event_type text, p_source text, p_payload jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  insert into public.webhook_events (event_id, event_type, source, payload)
  values (p_event_id, p_event_type, p_source, p_payload)
  on conflict (event_id) do nothing
  returning id into v_id;
  if v_id is null then
    return false;
  end if;
  insert into public.jobs (type, payload) values ('process_webhook_event', jsonb_build_object('webhook_event_id', v_id));
  return true;
end;
$$;

/**
 * Mengambil job yang siap (pending & sudah waktunya, atau running yang kuncinya kedaluwarsa) dan
 * menguncinya. FOR UPDATE SKIP LOCKED: runner yang berjalan bersamaan tidak pernah mengambil job yang sama.
 */
create function public.claim_jobs(
  p_limit integer,
  p_lock_seconds integer,
  p_types text[] default null,
  p_now timestamptz default now()
)
returns setof public.jobs
language sql
security invoker
set search_path = ''
as $$
  update public.jobs j
  set status = 'running',
      attempts = j.attempts + 1,
      locked_until = p_now + make_interval(secs => p_lock_seconds)
  where j.id in (
    select id from public.jobs
    where ((status = 'pending' and run_at <= p_now) or (status = 'running' and locked_until < p_now))
      and (p_types is null or type = any (p_types))
    order by run_at, id
    limit least(greatest(p_limit, 1), 50)
    for update skip locked
  )
  returning j.*;
$$;

/**
 * Pesan masuk dari Kontak: Kontak (Belum Dikenal bila baru), Percakapan, dan pesan dalam satu transaksi.
 * Hasil: {status: stored | duplicate | unknown_account, conversation_id?}.
 */
create function public.ingest_inbound_message(
  p_phone_number_id text,
  p_phone_e164 text,
  p_profile_name text,
  p_wamid text,
  p_type text,
  p_body text,
  p_raw jsonb,
  p_provider_timestamp timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_account_id uuid;
  v_contact_id uuid;
  v_conversation_id uuid;
  v_message_id uuid;
begin
  select id into v_account_id from public.whatsapp_accounts where phone_number_id = p_phone_number_id;
  if v_account_id is null then
    return jsonb_build_object('status', 'unknown_account');
  end if;

  insert into public.contacts (phone_e164, name, source, last_inbound_at)
  values (p_phone_e164, left(coalesce(btrim(p_profile_name), ''), 120), 'inbound', p_provider_timestamp)
  on conflict (phone_e164) do update
    set last_inbound_at = greatest(public.contacts.last_inbound_at, excluded.last_inbound_at)
  returning id into v_contact_id;

  insert into public.conversations (contact_id, whatsapp_account_id, last_message_at)
  values (v_contact_id, v_account_id, p_provider_timestamp)
  on conflict (contact_id, whatsapp_account_id) do update
    set last_message_at = greatest(public.conversations.last_message_at, excluded.last_message_at),
        status = 'open'
  returning id into v_conversation_id;

  insert into public.messages (conversation_id, direction, sender, type, body, wamid, raw, provider_timestamp)
  values (v_conversation_id, 'inbound', 'contact', p_type, p_body, p_wamid, p_raw, p_provider_timestamp)
  on conflict (wamid) do nothing
  returning id into v_message_id;

  if v_message_id is null then
    return jsonb_build_object('status', 'duplicate', 'conversation_id', v_conversation_id);
  end if;
  return jsonb_build_object('status', 'stored', 'conversation_id', v_conversation_id);
end;
$$;

revoke execute on function public.record_webhook_event(text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.claim_jobs(integer, integer, text[], timestamptz) from public, anon, authenticated;
revoke execute on function public.ingest_inbound_message(text, text, text, text, text, text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.record_webhook_event(text, text, text, jsonb) to service_role;
grant execute on function public.claim_jobs(integer, integer, text[], timestamptz) to service_role;
grant execute on function public.ingest_inbound_message(text, text, text, text, text, text, jsonb, timestamptz) to service_role;
