-- Fase 8: Penghapusan Data Kontak atas permintaan pemilik data (UU PDP).
-- Satu transaksi: event webhook yang memuat nomor (beserta job-nya) dan Kontak dihapus; Percakapan,
-- pesan, label Kontak, dan riwayat Persetujuan ikut terhapus lewat ON DELETE CASCADE.
-- Fase Kampanye menambahkan campaign_recipients ke fungsi ini; statistik Kampanye disimpan sebagai
-- angka di tabel Kampanye sehingga tidak berubah.

create function public.delete_contact_permanently(p_contact_id uuid, p_confirm_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text;
  v_pattern text;
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa menghapus Kontak.' using errcode = '42501';
  end if;

  select phone_e164 into v_phone from public.contacts where id = p_contact_id for update;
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
    delete from public.webhook_events where payload::text like v_pattern returning id
  )
  delete from public.jobs where payload ->> 'webhook_event_id' in (select id::text from removed);

  delete from public.contacts where id = p_contact_id;

  -- Tanpa nomor atau nama: hanya siapa, kapan, dan ID Kontak yang sudah tidak ada.
  insert into public.audit_log (actor_id, action, entity_type, entity_id, note)
  values (auth.uid(), 'contact_deleted', 'contact', p_contact_id, '');
end;
$$;

revoke execute on function public.delete_contact_permanently(uuid, text) from public, anon;
grant execute on function public.delete_contact_permanently(uuid, text) to authenticated;
