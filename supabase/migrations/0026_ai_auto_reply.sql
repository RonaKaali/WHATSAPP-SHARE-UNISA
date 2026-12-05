-- Fase 12: Balasan AI Otomatis.
--
-- Pesan masuk pada Percakapan Mode AI menjadwalkan satu job `ai_reply` per Percakapan dengan debounce:
-- setiap pesan baru menggeser waktu jalannya, jadi beberapa pesan beruntun dijawab dalam satu panggilan AI.
-- Hasil AI (balas / Pengalihan ke Staf / Berhenti Berlangganan) disimpan atomik oleh apply_ai_outcome,
-- yang mengecek ulang Mode AI dan Jendela Layanan tepat sebelum pesan diantrikan.

-- Penanda jenis pesan AI (balasan, pemberitahuan Pengalihan, minta tulis teks) disimpan di raw->>'ai_kind'.
create index if not exists messages_ai_pending_idx on pesan.messages (conversation_id)
  where status = 'pending' and sender in ('ai', 'system');

/**
 * Jadwalkan (atau geser) job ai_reply untuk Percakapan. Tidak melakukan apa pun bila balasan otomatis mati,
 * Percakapan ditangani staf, atau tidak ada pesan yang belum dibalas. Mengembalikan true bila dijadwalkan.
 */
create or replace function pesan.schedule_ai_reply(p_conversation_id uuid, p_now timestamptz default now())
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_debounce integer;
  v_conv record;
  v_run_at timestamptz;
begin
  select auto_reply_enabled, debounce_seconds into v_enabled, v_debounce from sistem.ai_settings limit 1;
  if not coalesce(v_enabled, false) then
    return false;
  end if;
  select mode, assigned_to, unanswered_since into v_conv from pesan.conversations where id = p_conversation_id;
  if not found or v_conv.mode <> 'ai' or v_conv.assigned_to is not null or v_conv.unanswered_since is null then
    return false;
  end if;

  v_run_at := p_now + make_interval(secs => coalesce(v_debounce, 8));
  -- Satu job aktif per Percakapan. Job yang masih menunggu digeser; job yang sedang berjalan memeriksa
  -- sendiri pesan yang datang setelah ia mulai (lihat apply_ai_outcome.next_unanswered).
  insert into sistem.jobs (type, payload, run_at, dedupe_key, max_attempts)
  values ('ai_reply', jsonb_build_object('conversation_id', p_conversation_id), v_run_at, 'ai_reply:' || p_conversation_id, 3)
  on conflict (dedupe_key) where status in ('pending', 'running')
  do update set run_at = greatest(sistem.jobs.run_at, excluded.run_at)
    where sistem.jobs.status = 'pending';
  return true;
end;
$$;

/**
 * Simpan hasil satu giliran AI untuk Percakapan.
 *   p_cutoff : provider_timestamp pesan Kontak terakhir yang ikut dikirim ke AI.
 *   p_action : 'reply' | 'handover' | 'opt_out'.
 *   p_text   : isi balasan (reply) atau pemberitahuan sopan (handover; null = tanpa pemberitahuan).
 *   p_reason : alasan Pengalihan ke Staf.
 *   p_kind   : penanda di raw->>'ai_kind' (mis. 'reply', 'non_text_prompt', 'handover_notice').
 * Hasil: status 'skipped' bila Percakapan sudah ditangani staf / sudah dibalas; selain itu aksi yang
 * benar-benar dilakukan (reply bisa berubah jadi handover bila Jendela Layanan sudah tertutup), ID pesan
 * yang harus dikirim, dan next_unanswered (pesan Kontak yang datang setelah p_cutoff → jalankan lagi).
 */
create or replace function pesan.apply_ai_outcome(
  p_conversation_id uuid,
  p_cutoff timestamptz,
  p_action text,
  p_text text,
  p_reason text,
  p_kind text,
  p_now timestamptz default now()
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_conv record;
  v_window_open boolean;
  v_action text := p_action;
  v_reason text := p_reason;
  v_text text := nullif(btrim(coalesce(p_text, '')), '');
  v_next timestamptz;
  v_message_id uuid;
  v_confirmation text;
begin
  if p_action not in ('reply', 'handover', 'opt_out') then
    raise exception 'Aksi AI tidak dikenal: %', p_action using errcode = '22023';
  end if;

  select c.id, c.mode, c.assigned_to, c.unanswered_since, c.contact_id, ct.last_inbound_at
    into v_conv
  from pesan.conversations c join kontak.contacts ct on ct.id = c.contact_id
  where c.id = p_conversation_id
  for update of c;
  if not found or v_conv.mode <> 'ai' or v_conv.assigned_to is not null or v_conv.unanswered_since is null then
    return jsonb_build_object('status', 'skipped');
  end if;

  -- Jendela Layanan dicek tepat sebelum pesan diantrikan.
  v_window_open := v_conv.last_inbound_at is not null and v_conv.last_inbound_at > p_now - interval '24 hours';
  if v_action = 'reply' and (not v_window_open or v_text is null) then
    v_action := 'handover';
    v_reason := case when v_window_open then 'AI tidak memberi jawaban' else 'Jendela Layanan tertutup' end;
    v_text := null;
  end if;
  if not v_window_open then
    v_text := null;
  end if;

  select min(m.provider_timestamp) into v_next
  from pesan.messages m
  where m.conversation_id = p_conversation_id and m.direction = 'inbound'
    and m.provider_timestamp > coalesce(p_cutoff, '-infinity'::timestamptz);

  if v_action = 'reply' then
    insert into pesan.messages (conversation_id, direction, sender, type, body, status, idempotency_key, outbound_payload, raw)
    values (p_conversation_id, 'outbound', 'ai', 'text', left(v_text, 4096), 'pending', gen_random_uuid(),
            jsonb_build_object('text', left(v_text, 4096)), jsonb_build_object('ai_kind', coalesce(p_kind, 'reply')))
    returning id into v_message_id;
    update pesan.conversations
    set unanswered_since = v_next, last_message_at = greatest(last_message_at, p_now), status = 'open'
    where id = p_conversation_id;

  elsif v_action = 'opt_out' then
    update kontak.contacts
    set consent_status = 'opted_out', consent_at = least(p_now, now()), consent_source = 'Permintaan lewat AI'
    where id = v_conv.contact_id and consent_status <> 'opted_out';
    if v_window_open then
      select stop_confirmation_text into v_confirmation from sistem.ai_settings limit 1;
      insert into pesan.messages (conversation_id, direction, sender, type, body, status, idempotency_key, outbound_payload, raw)
      values (p_conversation_id, 'outbound', 'system', 'text', v_confirmation, 'pending', gen_random_uuid(),
              jsonb_build_object('text', v_confirmation), jsonb_build_object('ai_kind', 'opt_out_confirmation'))
      returning id into v_message_id;
    end if;
    update pesan.conversations
    set unanswered_since = v_next, last_message_at = greatest(last_message_at, p_now), status = 'open'
    where id = p_conversation_id;

  else
    -- Pengalihan ke Staf: Mode AI mati, masuk antrian Menunggu staf (unanswered_since tetap).
    update pesan.conversations
    set mode = 'human', assigned_to = null, status = 'open',
        handover_reason = left(coalesce(nullif(btrim(v_reason), ''), 'AI meminta staf menjawab'), 200),
        unanswered_since = coalesce(unanswered_since, p_now)
    where id = p_conversation_id;
    if v_text is not null then
      insert into pesan.messages (conversation_id, direction, sender, type, body, status, idempotency_key, outbound_payload, raw)
      values (p_conversation_id, 'outbound', 'ai', 'text', left(v_text, 4096), 'pending', gen_random_uuid(),
              jsonb_build_object('text', left(v_text, 4096)), jsonb_build_object('ai_kind', 'handover_notice'))
      returning id into v_message_id;
      update pesan.conversations set last_message_at = greatest(last_message_at, p_now) where id = p_conversation_id;
    end if;
    v_next := null;
  end if;

  return jsonb_build_object(
    'status', v_action,
    'message_id', v_message_id,
    'reason', case when v_action = 'handover' then v_reason end,
    'window_open', v_window_open,
    'next_unanswered', v_next
  );
end;
$$;

revoke all on function pesan.schedule_ai_reply(uuid, timestamptz) from public, anon, authenticated;
revoke all on function pesan.apply_ai_outcome(uuid, timestamptz, text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function pesan.schedule_ai_reply(uuid, timestamptz),
  pesan.apply_ai_outcome(uuid, timestamptz, text, text, text, text, timestamptz) to service_role;
