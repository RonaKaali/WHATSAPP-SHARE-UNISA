-- Fase 7: Inbox Staf CS. Antrian "Menunggu staf", ambil Percakapan, balasan staf, status pesan, realtime.
-- Tabel Percakapan & pesan tetap hanya bisa ditulis lewat fungsi di bawah (atau sistem); setiap fungsi
-- memeriksa sendiri siapa pemanggilnya.

-- 1) Kolom baru -------------------------------------------------------------------------------------

-- Pesan masuk terlama yang belum dibalas; null bila sudah dibalas. Dasar urutan antrian "Menunggu staf".
alter table public.conversations add column unanswered_since timestamptz;
create index conversations_queue_idx on public.conversations (unanswered_since nulls last, id)
  where status = 'open' and mode = 'human' and assigned_to is null;

-- Isi permintaan kirim (teks atau Template + parameter), untuk kirim ulang.
alter table public.messages add column outbound_payload jsonb;
create unique index messages_idempotency_key on public.messages (idempotency_key) where idempotency_key is not null;

-- Percakapan lama: anggap pesan masuk terakhir belum dibalas.
update public.conversations c
set unanswered_since = c.last_message_at
where exists (select 1 from public.messages m where m.conversation_id = c.id and m.direction = 'inbound')
  and not exists (select 1 from public.messages m where m.conversation_id = c.id and m.direction = 'outbound');

-- 2) Pesan masuk menandai Percakapan belum dibalas ----------------------------------------------------

create or replace function public.ingest_inbound_message(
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

  insert into public.conversations (contact_id, whatsapp_account_id, last_message_at, unanswered_since)
  values (v_contact_id, v_account_id, p_provider_timestamp, p_provider_timestamp)
  on conflict (contact_id, whatsapp_account_id) do update
    set last_message_at = greatest(public.conversations.last_message_at, excluded.last_message_at),
        unanswered_since = coalesce(public.conversations.unanswered_since, excluded.unanswered_since),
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

-- 3) Siapa boleh menangani Percakapan -----------------------------------------------------------------

/** Admin aktif, atau Staf CS aktif yang memegang Percakapan itu. */
create function private.can_handle_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin()
      or (private.is_active_user() and exists (
            select 1 from public.conversations where id = p_conversation_id and assigned_to = auth.uid()));
$$;

/** Ambil Percakapan yang belum dipegang siapa pun. Atomik: dua staf bersamaan → satu berhasil. */
create function public.claim_conversation(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner text;
begin
  if not private.is_active_user() then
    raise exception 'Akun tidak aktif.' using errcode = '42501';
  end if;
  update public.conversations
  set assigned_to = auth.uid(), mode = 'human', status = 'open'
  where id = p_conversation_id and assigned_to is null;
  if found then
    return;
  end if;
  select coalesce(nullif(p.name, ''), p.email) into v_owner
  from public.conversations c left join public.profiles p on p.id = c.assigned_to
  where c.id = p_conversation_id;
  if not found then
    raise exception 'Percakapan tidak ditemukan.' using errcode = 'P0002';
  end if;
  raise exception 'Percakapan ini sudah diambil %.', coalesce(v_owner, 'staf lain') using errcode = 'P0001';
end;
$$;

/** Admin mengalihkan Percakapan ke antrian staf (AI otomatis baru ada di Fase 12). */
create function public.handover_to_staff(p_conversation_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa mengalihkan Percakapan.' using errcode = '42501';
  end if;
  update public.conversations
  set mode = 'human', assigned_to = null, status = 'open',
      handover_reason = left(nullif(btrim(p_reason), ''), 200),
      unanswered_since = coalesce(unanswered_since, now())
  where id = p_conversation_id;
end;
$$;

create function public.resolve_conversation(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_handle_conversation(p_conversation_id) then
    raise exception 'Hanya staf yang memegang Percakapan ini atau Admin.' using errcode = '42501';
  end if;
  update public.conversations
  set status = 'resolved', assigned_to = null, unanswered_since = null
  where id = p_conversation_id;
end;
$$;

create function public.return_to_ai(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_handle_conversation(p_conversation_id) then
    raise exception 'Hanya staf yang memegang Percakapan ini atau Admin.' using errcode = '42501';
  end if;
  update public.conversations
  set mode = 'ai', assigned_to = null, handover_reason = null
  where id = p_conversation_id;
end;
$$;

-- 4) Balasan staf ----------------------------------------------------------------------------------------

/**
 * Menyimpan balasan staf sebagai `pending` dengan Idempotency-Key SEBELUM dikirim ke Kirimdev.
 * Teks bebas hanya saat Jendela Layanan terbuka (24 jam sejak pesan terakhir dari Kontak); Template kapan saja.
 * Berhenti Berlangganan hanya berlaku untuk Kampanye, jadi tidak diperiksa di sini.
 */
create function public.queue_outbound_message(p_conversation_id uuid, p_type text, p_body text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
  from public.conversations c join public.contacts ct on ct.id = c.contact_id
  where c.id = p_conversation_id;
  if p_type = 'text' and (v_last_inbound is null or v_last_inbound <= now() - interval '24 hours') then
    raise exception 'Jendela Layanan sudah tertutup. Kirim Template.' using errcode = 'P0001';
  end if;

  insert into public.messages (conversation_id, direction, sender, type, body, status, idempotency_key, sent_by_user_id, outbound_payload)
  values (p_conversation_id, 'outbound', 'staff', p_type, p_body, 'pending', v_key, auth.uid(), p_payload)
  returning id into v_id;

  update public.conversations
  set last_message_at = now(), unanswered_since = null, status = 'open'
  where id = p_conversation_id;

  return jsonb_build_object('message_id', v_id, 'idempotency_key', v_key);
end;
$$;

/** Kirim ulang pesan gagal: kembali `pending` dengan Idempotency-Key baru. */
create function public.prepare_resend(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversation_id uuid;
  v_type text;
  v_last_inbound timestamptz;
begin
  select m.conversation_id, m.type into v_conversation_id, v_type
  from public.messages m
  where m.id = p_message_id and m.direction = 'outbound' and m.sender = 'staff' and m.status = 'failed';
  if v_conversation_id is null then
    raise exception 'Pesan ini tidak bisa dikirim ulang.' using errcode = 'P0002';
  end if;
  if not private.can_handle_conversation(v_conversation_id) then
    raise exception 'Ambil Percakapan ini dulu sebelum mengirim ulang.' using errcode = '42501';
  end if;
  select ct.last_inbound_at into v_last_inbound
  from public.conversations c join public.contacts ct on ct.id = c.contact_id where c.id = v_conversation_id;
  if v_type = 'text' and (v_last_inbound is null or v_last_inbound <= now() - interval '24 hours') then
    raise exception 'Jendela Layanan sudah tertutup. Kirim Template.' using errcode = 'P0001';
  end if;
  update public.messages
  set status = 'pending', error_code = null, idempotency_key = gen_random_uuid(), sent_by_user_id = auth.uid()
  where id = p_message_id;
end;
$$;

-- 5) Status pesan dari webhook (state machine, sama dengan src/domain/message-status.ts) ---------------

create function public.apply_message_status(p_wamid text, p_status text, p_error_code text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_current text;
  v_next text;
  v_rank_current int;
  v_rank_new int;
begin
  select id, status into v_id, v_current from public.messages where wamid = p_wamid for update;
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
    update public.messages
    set status = v_next,
        error_code = case when v_next = 'failed' then coalesce(p_error_code, error_code) else null end
    where id = v_id;
  end if;
  return true;
end;
$$;

-- 6) Staf dinonaktifkan → Percakapannya kembali ke antrian -------------------------------------------

create function private.release_conversations_of_inactive_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_active and not new.is_active then
    update public.conversations
    set assigned_to = null, unanswered_since = coalesce(unanswered_since, now())
    where assigned_to = new.id and status = 'open';
  end if;
  return new;
end;
$$;

create trigger release_conversations_of_inactive_user
  after update of is_active on public.profiles
  for each row execute function private.release_conversations_of_inactive_user();

-- 7) Hak akses fungsi ------------------------------------------------------------------------------------

revoke execute on function private.can_handle_conversation(uuid) from public, anon;
grant execute on function private.can_handle_conversation(uuid) to authenticated;

revoke execute on function public.claim_conversation(uuid) from public, anon;
revoke execute on function public.handover_to_staff(uuid, text) from public, anon;
revoke execute on function public.resolve_conversation(uuid) from public, anon;
revoke execute on function public.return_to_ai(uuid) from public, anon;
revoke execute on function public.queue_outbound_message(uuid, text, text, jsonb) from public, anon;
revoke execute on function public.prepare_resend(uuid) from public, anon;
grant execute on function public.claim_conversation(uuid) to authenticated;
grant execute on function public.handover_to_staff(uuid, text) to authenticated;
grant execute on function public.resolve_conversation(uuid) to authenticated;
grant execute on function public.return_to_ai(uuid) to authenticated;
grant execute on function public.queue_outbound_message(uuid, text, text, jsonb) to authenticated;
grant execute on function public.prepare_resend(uuid) to authenticated;

revoke execute on function public.apply_message_status(text, text, text) from public, anon, authenticated;
grant execute on function public.apply_message_status(text, text, text) to service_role;

-- 8) Realtime: pesan & Percakapan baru tampil tanpa reload (tetap tunduk pada RLS select) --------------

alter publication supabase_realtime add table public.messages, public.conversations;
