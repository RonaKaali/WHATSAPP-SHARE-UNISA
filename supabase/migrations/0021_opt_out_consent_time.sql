-- Opt-out dari WhatsApp saat kirim Kampanye: tanggal Persetujuan memakai least(waktu runner, waktu database),
-- agar selisih jam server tidak melanggar aturan "Tanggal Persetujuan tidak boleh di masa depan".
create or replace function kampanye.record_recipient_failed(p_recipient_id uuid, p_code text, p_message text, p_retryable boolean, p_opt_out boolean, p_now timestamptz)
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
    set consent_status = 'opted_out', consent_at = least(p_now, now()), consent_source = 'WhatsApp: Kontak menolak pesan promosi'
    where id = v_contact_id and consent_status <> 'opted_out';
  end if;
end;
$$;
