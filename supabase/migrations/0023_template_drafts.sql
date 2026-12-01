-- Draf Template yang disimpan di aplikasi lalu diajukan ke Kirimdev/Meta saat "Sinkron sekarang"
-- (POST /{phone_number_id}/templates). Terpisah dari pesan.templates agar draf tidak pernah bisa dipakai
-- Kampanye sebelum disetujui Meta; setelah diajukan, Template-nya masuk ke pesan.templates lewat sinkron.

create table pesan.template_drafts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name ~ '^[a-z0-9_]{1,512}$'),
  language text not null default 'id' check (language ~ '^[a-z]{2,3}(_[A-Z]{2})?$'),
  category text not null check (category in ('MARKETING', 'UTILITY')),
  body_text text not null check (char_length(body_text) between 1 and 1024),
  footer_text text check (footer_text is null or char_length(footer_text) between 1 and 60),
  -- Contoh isi tiap variabel {{1}}, {{2}}, … (wajib untuk pengajuan ke Meta).
  body_examples text[] not null default '{}',
  note text not null default '',
  -- draft: belum diajukan; submitted: sudah diterima Kirimdev; failed: pengajuan ditolak (lihat submit_error).
  status text not null default 'draft' check (status in ('draft', 'submitted', 'failed')),
  submit_error text check (char_length(submit_error) <= 500),
  whatsapp_account_id uuid references pesan.whatsapp_accounts (id) on delete set null,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch_updated_at before update on pesan.template_drafts
  for each row execute function private.touch_updated_at();

alter table pesan.template_drafts enable row level security;
revoke all on pesan.template_drafts from anon, authenticated;
grant select, delete on pesan.template_drafts to authenticated;
create policy "admin membaca draf Template" on pesan.template_drafts
  for select to authenticated using ((select private.is_admin()));
create policy "admin menghapus draf yang belum diajukan" on pesan.template_drafts
  for delete to authenticated using ((select private.is_admin()) and status <> 'submitted');
