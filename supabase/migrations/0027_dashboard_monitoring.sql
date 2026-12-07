-- Fase 13: Dashboard & Pemantauan.
--
-- Angka Dashboard Admin dan kesehatan integrasi dihitung di database dalam satu panggilan (SECURITY DEFINER,
-- hanya Admin), karena tabel sistem (webhook_events, runner_heartbeats, jobs) tidak bisa dibaca pengguna.

alter table sistem.ai_settings
  add column if not exists webhook_alert_hours integer not null default 24
    check (webhook_alert_hours between 1 and 168);

comment on column sistem.ai_settings.webhook_alert_hours is
  'Peringatan di Dashboard/Integrasi bila tidak ada webhook Kirimdev selama sekian jam.';

/**
 * Angka Dashboard Admin.
 *   p_from         : awal periode (Hari ini / 7 hari / 30 hari / Bulan ini, dihitung dalam WIB oleh aplikasi).
 *   p_month_start  : awal bulan berjalan (WIB) untuk biaya AI.
 *   p_stuck_before : Percakapan Mode AI yang belum dibalas sejak sebelum waktu ini ikut dihitung menunggu staf.
 */
create or replace function sistem.dashboard_admin(p_from timestamptz, p_month_start timestamptz, p_stuck_before timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_auto boolean;
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa melihat angka ini.' using errcode = '42501';
  end if;
  select auto_reply_enabled into v_auto from sistem.ai_settings limit 1;

  return jsonb_build_object(
    'active_campaigns', (
      select jsonb_build_object(
        'running', count(*) filter (where status = 'running'),
        'paused', count(*) filter (where status = 'paused'),
        'scheduled', count(*) filter (where status = 'scheduled'))
      from kampanye.campaigns where status in ('running', 'paused', 'scheduled')),
    'campaign_messages', (
      select jsonb_build_object(
        'sent', count(*) filter (where sent_at >= p_from and status in ('sent', 'delivered', 'read')),
        'failed', count(*) filter (where failed_at >= p_from and status = 'failed'))
      from kampanye.campaign_recipients
      where sent_at >= p_from or failed_at >= p_from),
    'chat_messages', (
      select coalesce(jsonb_object_agg(sender, jsonb_build_object('sent', sent, 'failed', failed)), '{}'::jsonb)
      from (
        select sender,
               count(*) filter (where status in ('sent', 'delivered', 'read')) as sent,
               count(*) filter (where status = 'failed') as failed
        from pesan.messages
        where direction = 'outbound' and sender in ('staff', 'ai', 'system') and created_at >= p_from
        group by sender
      ) s),
    'campaigns', (
      select coalesce(jsonb_agg(row_to_json(x) order by x.started_at desc), '[]'::jsonb)
      from (
        select c.id, c.name, c.status, c.started_at,
               case when c.status in ('completed', 'cancelled') and c.stats <> '{}'::jsonb then c.stats
                    else private.campaign_stats(c.id) end as stats
        from kampanye.campaigns c
        where c.started_at is not null
        order by c.started_at desc
        limit 8
      ) x),
    'registration_interest', (
      select count(distinct conversation_id) from sistem.ai_runs
      where intent = 'registration_interest' and not is_playground and created_at >= p_from),
    'waiting', (
      select count(*) from pesan.conversations
      where status = 'open' and assigned_to is null and unanswered_since is not null
        and (not coalesce(v_auto, false) or mode = 'human' or unanswered_since < p_stuck_before)),
    'ai_month', (
      select jsonb_build_object(
        'cost', coalesce(sum(cost), 0),
        'cost_playground', coalesce(sum(cost) filter (where is_playground), 0),
        'runs', count(*),
        'replied', count(*) filter (where outcome = 'replied' and not is_playground),
        'handover', count(*) filter (where outcome = 'handover' and not is_playground))
      from sistem.ai_runs where created_at >= p_month_start)
  );
end;
$$;

/** Kesehatan integrasi untuk halaman Integrasi dan peringatan gangguan di Dashboard. Hanya Admin. */
create or replace function sistem.integration_health()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa melihat status integrasi.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'last_webhook_at', (select max(received_at) from sistem.webhook_events),
    'events_failed_24h', (select count(*) from sistem.webhook_events where status = 'failed' and received_at > now() - interval '24 hours'),
    'events_ignored_24h', (select count(*) from sistem.webhook_events where status = 'ignored' and received_at > now() - interval '24 hours'),
    'last_heartbeat_at', (select max(coalesce(finished_at, started_at)) from sistem.runner_heartbeats),
    'jobs_waiting', (select count(*) from sistem.jobs where status in ('pending', 'running') and run_at <= now()),
    'jobs_failed_24h', (select count(*) from sistem.jobs where status = 'failed' and updated_at > now() - interval '24 hours'),
    'webhook_alert_hours', (select webhook_alert_hours from sistem.ai_settings limit 1),
    'whatsapp_accounts', (select count(*) from pesan.whatsapp_accounts)
  );
end;
$$;

/** Log event webhook (tanpa isi payload), terbaru dulu, bisa difilter per status. Hanya Admin. */
create or replace function sistem.list_webhook_events(p_status text default null, p_before bigint default null, p_limit integer default 50)
returns table (id bigint, event_type text, status text, error text, received_at timestamptz, processed_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa melihat log webhook.' using errcode = '42501';
  end if;
  return query
    select e.id, e.event_type, e.status, left(e.error, 300), e.received_at, e.processed_at
    from sistem.webhook_events e
    where (p_status is null or e.status = p_status) and (p_before is null or e.id < p_before)
    order by e.id desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

/** Proses ulang event webhook yang gagal atau diabaikan (mis. setelah nomor WhatsApp didaftarkan). Hanya Admin. */
create or replace function sistem.reprocess_webhook_event(p_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa memproses ulang event.' using errcode = '42501';
  end if;
  update sistem.webhook_events
  set status = 'received', error = null, processed_at = null
  where id = p_id and status in ('failed', 'ignored');
  if not found then
    return false;
  end if;
  insert into sistem.jobs (type, payload, dedupe_key)
  values ('process_webhook_event', jsonb_build_object('webhook_event_id', p_id), 'reprocess_webhook_event:' || p_id)
  on conflict do nothing;
  return true;
end;
$$;

revoke all on function sistem.dashboard_admin(timestamptz, timestamptz, timestamptz),
  sistem.integration_health(),
  sistem.list_webhook_events(text, bigint, integer),
  sistem.reprocess_webhook_event(bigint) from public, anon;
grant execute on function sistem.dashboard_admin(timestamptz, timestamptz, timestamptz),
  sistem.integration_health(),
  sistem.list_webhook_events(text, bigint, integer),
  sistem.reprocess_webhook_event(bigint) to authenticated, service_role;
